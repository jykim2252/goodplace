/**
 * jangkimPlace 지명 유효성 검증 엔진 (validator.js)
 * - 요구사항 6: 여행지는 반드시 실제 지명 이름이어야 하며, 지명이 아닌 곳은 차단한다.
 */
window.jangkimPlace = window.jangkimPlace || {};

window.jangkimPlace.Validator = (function () {
  const { API, ALLOWED_PLACE_CLASSES, ALLOWED_PLACE_TYPES, BLOCKED_OSM_CLASSES, NON_PLACE_BLOCKLIST, WIKI_GEO_POSITIVE_REGEX, WIKI_NON_GEO_REGEX, fetchWithTimeout } =
    window.jangkimPlace.Config;

  /** 동일 세션 내 반복 지명 검증 요청 캐시 */
  const validationCache = new Map();

  /**
   * 비교용 문자열 정규화 (공백, 괄호, 행정 접미사 일부 제거)
   * @param {string} text
   * @returns {string}
   */
  function normalizeForMatch(text) {
    return (text || '')
      .toLowerCase()
      .replace(/\([^)]*\)/g, '')
      .replace(/[^\p{L}\p{N}]/gu, '')
      .trim();
  }

  /**
   * 한국어 지명 약칭/행정접미사 제거 (예: "경주시" -> "경주", "제주특별자치도" -> "제주")
   * @param {string} name
   * @returns {string}
   */
  function stripKoreanAdminSuffix(name) {
    return (name || '')
      .trim()
      .replace(/(특별자치시|특별자치도|특별시|광역시)$/u, '')
      .replace(/(시|군|도)$/u, (match, _p1, offset, str) => (str.length >= 3 ? '' : match))
      .trim();
  }

  /**
   * 입력 문자열에 대한 1차 정적 형식 및 비지명 사전 검증
   * @param {string} rawInput
   * @returns {{ valid: boolean, cleaned?: string, reason?: string }}
   */
  function checkStaticInput(rawInput) {
    const cleaned = (rawInput || '').trim().replace(/\s+/g, ' ');

    if (!cleaned) {
      return { valid: false, reason: '여행하고 싶은 지명 이름을 입력해 주세요. (예: 제주도, 경주, 교토, 파리)' };
    }

    if (cleaned.length < 2) {
      return { valid: false, reason: `'${cleaned}'은(는) 너무 짧아 지명으로 인식할 수 없습니다. 두 글자 이상의 실제 지명을 입력해 주세요.` };
    }

    if (cleaned.length > 40) {
      return { valid: false, reason: '문장이 아닌 지명 이름만 입력해 주세요. (예: 부산, 강릉, 바르셀로나)' };
    }

    // URL, 이메일, 숫자/기호만, 자음/모음 단자음 반복 차단
    if (/^(https?:\/\/|www\.)/i.test(cleaned) || /@/.test(cleaned)) {
      return { valid: false, reason: '웹 주소나 이메일이 아닌 실제 지명 이름을 입력해 주세요.' };
    }

    if (/^[\d\s\-_.,!?@#$%^&*()+=~`[\]{}|\\/:;"'<>]+$/.test(cleaned)) {
      return { valid: false, reason: `'${cleaned}'은(는) 지명이 아닙니다. 숫자나 기호가 아닌 실제 지역/도시 이름을 입력해 주세요.` };
    }

    if (/[ㄱ-ㅎㅏ-ㅣ]/.test(cleaned)) {
      return { valid: false, reason: `'${cleaned}'은(는) 올바른 지명이 아닙니다. 완성된 지명 이름으로 입력해 주세요.` };
    }

    const lower = cleaned.toLowerCase();
    const compact = lower.replace(/\s+/g, '');
    if (NON_PLACE_BLOCKLIST.has(lower) || NON_PLACE_BLOCKLIST.has(compact)) {
      return {
        valid: false,
        reason: `'${cleaned}'은(는) 여행지 지명이 아닙니다. 사물·음식·일반 명사가 아닌 실제 도시, 지역, 국가, 섬 등의 지명 이름을 입력해 주세요.`,
      };
    }

    // "~맛집", "~카페", "~호텔", "~추천" 등 장소명 외 잡음 단어 포함 시 안내
    if (/(맛집|카페|식당|호텔|펜션|날씨|추천|가격|예약|항공권)$/.test(cleaned) && cleaned.length >= 4) {
      const possiblePlace = cleaned.replace(/\s*(맛집|카페|식당|호텔|펜션|날씨|추천|가격|예약|항공권)$/, '').trim();
      return {
        valid: false,
        reason: `검색어에 지명 외 단어가 포함되어 있습니다. '${possiblePlace}'처럼 순수한 지명 이름만 입력해 주세요.`,
      };
    }

    return { valid: true, cleaned };
  }

  /**
   * Nominatim 결과 후보가 입력어와 실제로 일치하는 유효 지명인지 평가
   * (Nominatim format=jsonv2에서는 class 대신 category 필드로 반환됨)
   * @param {string} query
   * @param {object} item
   * @returns {boolean}
   */
  function isValidNominatimCandidate(query, item) {
    if (!item || !item.lat || !item.lon) return false;

    const osmClass = (item.category || item.class || '').toLowerCase();
    const osmType = (item.type || '').toLowerCase();
    const addrType = (item.addresstype || '').toLowerCase();

    if (BLOCKED_OSM_CLASSES.has(osmClass)) return false;

    const classOk = ALLOWED_PLACE_CLASSES.has(osmClass);
    const typeOk = ALLOWED_PLACE_TYPES.has(osmType) || ALLOWED_PLACE_TYPES.has(addrType);
    if (!classOk || !typeOk) return false;

    // 지나치게 미미한 지명/소형 농가 등은 일반 명사 오매칭 방지를 위해 엄격 처리
    const importance = Number(item.importance || 0);
    if ((osmType === 'hamlet' || osmType === 'isolated_dwelling' || osmType === 'neighbourhood') && importance < 0.42) {
      return false;
    }

    // 이름 정합성 검사
    const qNorm = normalizeForMatch(query);
    const qStripped = normalizeForMatch(stripKoreanAdminSuffix(query));

    const namePool = [
      item.name,
      item.namedetails?.['name:ko'],
      item.namedetails?.['name:en'],
      item.namedetails?.['short_name'],
      item.namedetails?.['short_name:ko'],
      item.namedetails?.['official_name'],
      item.namedetails?.['alt_name'],
      (item.display_name || '').split(',')[0],
    ]
      .filter(Boolean)
      .flatMap((v) => String(v).split(';'));

    const matched = namePool.some((candidateName) => {
      const cNorm = normalizeForMatch(candidateName);
      const cStripped = normalizeForMatch(stripKoreanAdminSuffix(candidateName));
      if (!cNorm) return false;
      return (
        cNorm === qNorm ||
        cStripped === qStripped ||
        (qStripped.length >= 2 && (cNorm.startsWith(qStripped) || qNorm.startsWith(cStripped)))
      );
    });

    return matched;
  }

  /**
   * Nominatim 이용 정책(초당 최대 1건, 결과 캐시) 준수용 요청 대기열과 localStorage 캐시
   * https://operations.osmfoundation.org/policies/nominatim/
   */
  const NOMINATIM_INTERVAL_MS = 1100;
  const NOMINATIM_LAST_KEY = 'jangkimplace_nominatim_last_v1';
  const NOMINATIM_CACHE_KEY = 'jangkimplace_nominatim_cache_v1';
  const NOMINATIM_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  const NOMINATIM_CACHE_MAX = 60;
  const CACHED_NAME_KEYS = ['name:ko', 'name:en', 'short_name', 'short_name:ko', 'official_name', 'alt_name'];

  let nominatimQueue = Promise.resolve();
  let lastNominatimAt = 0;

  function readStorage(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_err) {
      // 스토리지 비활성/용량 초과 환경에서는 캐시 없이 동작
    }
  }

  /** 검증에 쓰는 필드만 남겨 캐시 용량을 줄인다 */
  function slimNominatimItem(item) {
    const namedetails = {};
    CACHED_NAME_KEYS.forEach((key) => {
      if (item.namedetails?.[key]) namedetails[key] = item.namedetails[key];
    });
    return {
      lat: item.lat,
      lon: item.lon,
      category: item.category || item.class,
      type: item.type,
      addresstype: item.addresstype,
      importance: item.importance,
      name: item.name,
      display_name: item.display_name,
      namedetails,
      address: { country: item.address?.country, country_code: item.address?.country_code },
    };
  }

  function saveNominatimCache(key, items) {
    const entries = Object.entries(readStorage(NOMINATIM_CACHE_KEY, {})).filter(([k]) => k !== key);
    entries.push([key, { at: Date.now(), items }]);
    entries.sort((a, b) => b[1].at - a[1].at);
    writeStorage(NOMINATIM_CACHE_KEY, Object.fromEntries(entries.slice(0, NOMINATIM_CACHE_MAX)));
  }

  /** 직전 호출(다른 탭 포함)로부터 최소 간격이 지날 때까지 대기 */
  async function waitForNominatimSlot() {
    const last = Math.max(lastNominatimAt, Number(readStorage(NOMINATIM_LAST_KEY, 0)) || 0);
    const wait = Math.min(last + NOMINATIM_INTERVAL_MS - Date.now(), NOMINATIM_INTERVAL_MS);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastNominatimAt = Date.now();
    writeStorage(NOMINATIM_LAST_KEY, lastNominatimAt);
  }

  /**
   * Nominatim API 조회 헬퍼 (캐시 우선, 한 번에 1건씩 순차 호출)
   * @returns {Promise<Array|null>} 통신 실패 시 null
   */
  function queryNominatim(paramsObj) {
    const params = new URLSearchParams({
      format: 'jsonv2',
      addressdetails: '1',
      namedetails: '1',
      limit: '8',
      'accept-language': 'ko,en',
      ...paramsObj,
    }).toString();

    const cached = readStorage(NOMINATIM_CACHE_KEY, {})[params];
    if (cached && Date.now() - cached.at < NOMINATIM_CACHE_TTL_MS) {
      return Promise.resolve(cached.items);
    }

    const request = nominatimQueue.then(async () => {
      await waitForNominatimSlot();
      try {
        const res = await fetchWithTimeout(`${API.NOMINATIM}?${params}`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (!Array.isArray(data)) return null;
        const items = data.map(slimNominatimItem);
        saveNominatimCache(params, items);
        return items;
      } catch (_err) {
        return null;
      }
    });
    nominatimQueue = request;
    return request;
  }

  /**
   * 후보 지명 우선순위 점수 계산 (city/island/state > suburb)
   */
  function rankNominatimCandidate(item) {
    const importance = Number(item.importance || 0);
    const addrType = (item.addresstype || item.type || '').toLowerCase();
    const typeBonus =
      addrType === 'city' || addrType === 'island' || addrType === 'state' || addrType === 'province'
        ? 0.25
        : addrType === 'country' || addrType === 'town' || addrType === 'county'
          ? 0.18
          : addrType === 'suburb' || addrType === 'city_district'
            ? -0.05
            : 0;
    return importance + typeBonus;
  }

  /**
   * 한국어/영문 Wikipedia로 지리적 지명 여부 교차 검증
   * @param {string} query
   * @returns {Promise<{ isGeo: boolean, isExplicitNonGeo: boolean, title?: string, extract?: string, lat?: number, lon?: number, enTitle?: string }>}
   */
  async function crossCheckWikipedia(query) {
    try {
      const params = new URLSearchParams({
        action: 'query',
        format: 'json',
        origin: '*',
        redirects: '1',
        titles: query,
        prop: 'extracts|coordinates|langlinks',
        exintro: '1',
        explaintext: '1',
        exsentences: '3',
        lllang: 'en',
      });

      const res = await fetchWithTimeout(`${API.KO_WIKI}?${params.toString()}`);
      if (!res.ok) return { isGeo: false, isExplicitNonGeo: false };
      const data = await res.json();
      const pages = data?.query?.pages || {};
      const page = Object.values(pages)[0];

      if (!page || page.missing !== undefined) {
        return { isGeo: false, isExplicitNonGeo: false };
      }

      const extract = page.extract || '';
      const coord = Array.isArray(page.coordinates) && page.coordinates[0] ? page.coordinates[0] : null;
      const enTitle = Array.isArray(page.langlinks) && page.langlinks[0] ? page.langlinks[0]['*'] : null;

      const hasGeoText = WIKI_GEO_POSITIVE_REGEX.test(extract);
      const hasNonGeoText = WIKI_NON_GEO_REGEX.test(extract);

      if (hasNonGeoText && !coord && !hasGeoText) {
        return { isGeo: false, isExplicitNonGeo: true, title: page.title, extract };
      }

      if (coord && (hasGeoText || !hasNonGeoText)) {
        return {
          isGeo: true,
          isExplicitNonGeo: false,
          title: page.title,
          extract,
          lat: coord.lat,
          lon: coord.lon,
          enTitle,
        };
      }

      return { isGeo: false, isExplicitNonGeo: hasNonGeoText, title: page.title, extract };
    } catch (_err) {
      return { isGeo: false, isExplicitNonGeo: false };
    }
  }

  /**
   * 지명의 규모(도시/광역/국가/섬)에 따른 합리적 명소 탐색 반경(km) 계산
   * @param {string} type
   * @returns {number}
   */
  function estimateSearchRadiusKm(type) {
    const t = (type || '').toLowerCase();
    if (t === 'country') return 350;
    if (t === 'state' || t === 'province' || t === 'region') return 140;
    if (t === 'island' || t === 'archipelago' || t === 'county') return 90;
    return 55;
  }

  /**
   * 최종 지명 검증 함수
   * @param {string} rawInput 사용자가 입력한 여행지
   * @returns {Promise<{ valid: boolean, reason?: string, place?: object }>}
   */
  async function validatePlaceName(rawInput) {
    const staticCheck = checkStaticInput(rawInput);
    if (!staticCheck.valid) {
      return { valid: false, reason: staticCheck.reason };
    }

    const query = staticCheck.cleaned;
    const cacheKey = query.toLowerCase();
    if (validationCache.has(cacheKey)) {
      return validationCache.get(cacheKey);
    }

    // 1. OpenStreetMap Nominatim 지명 검색(1초 간격 순차) + Wikipedia 교차 확인
    const [nomPrimary, wikiCheck] = await Promise.all([queryNominatim({ q: query }), crossCheckWikipedia(query)]);

    // 첫 조회에서 도시·섬·국가급 지명을 찾았으면 두 번째 조회(1초 대기)를 생략한다
    const hasMajorPlace = (nomPrimary || []).some(
      (item) =>
        isValidNominatimCandidate(query, item) &&
        /^(city|island|state|province|country|town|county)$/.test(item.addresstype || item.type || '')
    );
    const nomSettlement = hasMajorPlace ? [] : await queryNominatim({ q: query, featureType: 'settlement' });

    let lookupFailed = !nomPrimary || !nomSettlement;
    let combinedNom = [...(nomPrimary || []), ...(nomSettlement || [])];

    // 한국어 약칭 도시명(예: 경주, 강릉, 여수, 전주, 교토 등)이 기차역으로 가려질 경우 행정접미사 보조 조회
    let validCandidates = combinedNom
      .filter((item) => isValidNominatimCandidate(query, item))
      .sort((a, b) => rankNominatimCandidate(b) - rankNominatimCandidate(a));

    const isBareKoreanName =
      /^[가-힣]{2,4}$/.test(query) && !/(시|군|도|구|읍|면)$/.test(query);

    if (validCandidates.length === 0 && isBareKoreanName && !wikiCheck.isExplicitNonGeo) {
      // '시'에서 찾으면 '군'은 조회하지 않아 호출 수를 줄인다
      for (const suffix of ['시', '군']) {
        const found = await queryNominatim({ q: `${query}${suffix}` });
        if (!found) lookupFailed = true;
        combinedNom = [...combinedNom, ...(found || [])];
        validCandidates = combinedNom
          .filter((item) => isValidNominatimCandidate(query, item))
          .sort((a, b) => rankNominatimCandidate(b) - rankNominatimCandidate(a));
        if (validCandidates.length > 0) break;
      }
    }

    const best = validCandidates[0];

    // 일반 명사가 우연히 해외 작은 마을(importance 낮음)과 겹치는 오매칭 차단
    if (wikiCheck.isExplicitNonGeo && (!best || Number(best.importance || 0) < 0.55)) {
      const rejected = {
        valid: false,
        reason: `'${query}'은(는) 여행지 지명이 아닙니다. 실제 국가, 도시, 지역, 섬 등의 지명 이름을 입력해 주세요.`,
      };
      validationCache.set(cacheKey, rejected);
      return rejected;
    }

    if (best) {
      const koName =
        best.namedetails?.['name:ko'] ||
        (/[\uAC00-\uD7A3]/.test(query) ? query : best.name) ||
        query;
      const enName = best.namedetails?.['name:en'] || wikiCheck.enTitle || best.name || query;
      const country = best.address?.country || '';
      const placeType = best.addresstype || best.type || 'place';

      const result = {
        valid: true,
        place: {
          input: query,
          koName,
          cleanKoName: stripKoreanAdminSuffix(koName) || koName,
          enName,
          displayName: best.display_name || koName,
          country,
          countryCode: (best.address?.country_code || '').toUpperCase(),
          lat: Number(best.lat),
          lon: Number(best.lon),
          placeType,
          maxRadiusKm: estimateSearchRadiusKm(placeType),
          wikiTitle: wikiCheck.isGeo ? wikiCheck.title : null,
        },
      };
      validationCache.set(cacheKey, result);
      return result;
    }

    // Nominatim에 없거나 일시 지연되었지만 Wikipedia에서 명확한 지리 좌표+지명 확인된 경우 허용
    if (wikiCheck.isGeo && typeof wikiCheck.lat === 'number' && typeof wikiCheck.lon === 'number') {
      const result = {
        valid: true,
        place: {
          input: query,
          koName: wikiCheck.title || query,
          cleanKoName: stripKoreanAdminSuffix(wikiCheck.title || query) || query,
          enName: wikiCheck.enTitle || query,
          displayName: wikiCheck.title || query,
          country: '',
          countryCode: '',
          lat: wikiCheck.lat,
          lon: wikiCheck.lon,
          placeType: 'region',
          maxRadiusKm: 80,
          wikiTitle: wikiCheck.title,
        },
      };
      validationCache.set(cacheKey, result);
      return result;
    }

    const rejected = {
      valid: false,
      reason: `'${query}'에 해당하는 실제 여행지 지명을 찾을 수 없습니다. 지명이 아닌 일반 단어는 여행 장소로 입력할 수 없습니다. (예: 제주도, 경주, 부산, 교토, 파리)`,
    };
    // 일시적인 통신 실패로 생긴 거절은 기억하지 않아 다시 시도할 수 있게 한다
    if (lookupFailed) {
      rejected.reason = '지도 서비스에 일시적으로 연결할 수 없어 지명을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.';
      return rejected;
    }
    validationCache.set(cacheKey, rejected);
    return rejected;
  }

  return {
    validatePlaceName,
    stripKoreanAdminSuffix,
  };
})();
