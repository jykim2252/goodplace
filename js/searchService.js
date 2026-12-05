/**
 * jangkimPlace 실시간 웹 검색 엔진 (searchService.js)
 * - Wikipedia Action API (검색, GeoSearch, Pageviews, PageImages) + Wikimedia Commons API
 * - 인기 명소 5곳과 추가 추천지 5곳, 각 장소에 맞는 고화질 실사 사진을 수집한다.
 */
window.jangkimPlace = window.jangkimPlace || {};

window.jangkimPlace.SearchService = (function () {
  const {
    API,
    TOURISM_POSITIVE_REGEX,
    NON_SPOT_TITLE_REGEX,
    ADMIN_UNIT_TITLE_REGEX,
    NON_SPOT_EXTRACT_REGEX,
    BAD_IMAGE_REGEX,
  } = window.jangkimPlace.Config;

  /** 중복 제거용 명소 제목 키 정규화 */
  function normalizeSpotKey(title) {
    return String(title || '')
      .replace(/\s*\([^)]*\)\s*/g, '')
      .toLowerCase()
      .trim();
  }

  /**
   * 두 위경도 좌표 간 직선 거리(km) 계산 (Haversine 공식)
   */
  function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * 이미지 URL/파일명이 실제 여행 사진으로 적합한지 검사
   * (upload.wikimedia.org/wikipedia/... 호스트 경로 오차단을 막기 위해 파일명만 검사)
   * @param {string} url
   * @param {string} fileName
   * @returns {boolean}
   */
  function isValidPhoto(url, fileName = '') {
    if (!url || typeof url !== 'string') return false;
    let decodedName = fileName || '';
    try {
      const pathPart = new URL(url).pathname.split('/').pop() || '';
      decodedName = `${decodeURIComponent(pathPart)} ${fileName}`.toLowerCase();
    } catch (_err) {
      decodedName = `${url.split('/').pop() || ''} ${fileName}`.toLowerCase();
    }
    if (BAD_IMAGE_REGEX.test(decodedName)) return false;
    return /\.(jpe?g|png|webp)(\?|$)/i.test(url) || /\/thumb\/.+\.(jpe?g|png|webp)/i.test(url);
  }

  /**
   * Wikipedia pageviews 객체에서 최근 조회수 합계 계산
   */
  function sumPageviews(pvObj) {
    if (!pvObj || typeof pvObj !== 'object') return 0;
    return Object.values(pvObj).reduce((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
  }

  /**
   * Wikipedia API 공통 GET 호출
   */
  async function fetchWiki(endpoint, paramsObj) {
    const params = new URLSearchParams({
      format: 'json',
      origin: '*',
      ...paramsObj,
    });
    try {
      const res = await fetch(`${endpoint}?${params.toString()}`);
      if (!res.ok) return null;
      return await res.json();
    } catch (_err) {
      return null;
    }
  }

  /**
   * 문서 목록 조회. 위키백과는 설명·좌표·조회수를 한 번에 일부 문서만 채워 주므로
   * 같은 묶음이 완성될 때(batchcomplete)까지 이어서 받아 합친다.
   */
  async function fetchWikiPages(endpoint, paramsObj) {
    const merged = new Map();
    let next = {};
    for (let i = 0; i < 8; i++) {
      const data = await fetchWiki(endpoint, { ...paramsObj, ...next });
      Object.values(data?.query?.pages || {}).forEach((page) => {
        const key = page.pageid || page.title;
        merged.set(key, { ...merged.get(key), ...page });
      });
      if (!data?.continue || data.batchcomplete !== undefined) break;
      next = data.continue;
    }
    return [...merged.values()];
  }

  /**
   * 1. 여행지 지명 자체의 대표 설명, 대표 사진, 영문 제목 수집
   */
  async function fetchPlaceOverview(place) {
    const candidateTitles = [place.wikiTitle, place.koName, place.input, place.cleanKoName].filter(Boolean);
    const uniqueTitles = [...new Set(candidateTitles)];

    let bestPage = null;

    for (const title of uniqueTitles) {
      const data = await fetchWiki(API.KO_WIKI, {
        action: 'query',
        redirects: '1',
        titles: title,
        prop: 'extracts|pageimages|info|langlinks',
        inprop: 'url',
        exintro: '1',
        explaintext: '1',
        exsentences: '5',
        piprop: 'thumbnail|name',
        pithumbsize: '1600',
        lllang: 'en',
      });
      const page = data?.query?.pages ? Object.values(data.query.pages)[0] : null;
      if (page && page.missing === undefined && page.extract) {
        bestPage = page;
        break;
      }
    }

    // 한국어 위키에서 못 찾으면 검색 API로 첫 문서 시도
    if (!bestPage) {
      const searchData = await fetchWiki(API.KO_WIKI, {
        action: 'query',
        generator: 'search',
        gsrsearch: place.koName,
        gsrlimit: '3',
        prop: 'extracts|pageimages|info|langlinks',
        inprop: 'url',
        exintro: '1',
        explaintext: '1',
        exsentences: '4',
        piprop: 'thumbnail|name',
        pithumbsize: '1600',
        lllang: 'en',
      });
      const pages = searchData?.query?.pages ? Object.values(searchData.query.pages) : [];
      bestPage = pages.sort((a, b) => (a.index || 99) - (b.index || 99))[0] || null;
    }

    const thumbUrl = bestPage?.thumbnail?.source || '';
    const pageImage = bestPage?.pageimage || '';
    const coverImage = isValidPhoto(thumbUrl, pageImage)
      ? {
          url: thumbUrl,
          fileName: pageImage,
          wikiApi: API.KO_WIKI,
          sourceUrl: bestPage.fullurl || '',
        }
      : null;

    const enTitleFromWiki =
      Array.isArray(bestPage?.langlinks) && bestPage.langlinks[0] ? bestPage.langlinks[0]['*'] : null;

    return {
      title: bestPage?.title || place.koName,
      summary: (bestPage?.extract || '').replace(/\s+/g, ' ').trim(),
      wikiUrl: bestPage?.fullurl || '',
      enTitle: enTitleFromWiki || place.enName,
      coverImage,
    };
  }

  /**
   * 2. Wikipedia 검색/GeoSearch 결과에서 후보 명소 추출
   */
  async function queryKoWikiBySearch(searchQuery, limit = 20, sort = 'relevance') {
    return fetchWikiPages(API.KO_WIKI, {
      action: 'query',
      generator: 'search',
      gsrsearch: searchQuery,
      gsrsort: sort,
      gsrlimit: String(limit),
      prop: 'extracts|pageimages|coordinates|pageviews|info',
      inprop: 'url',
      exintro: '1',
      explaintext: '1',
      exsentences: '4',
      piprop: 'thumbnail|name',
      pithumbsize: '1200',
      pvipdays: '60',
      colimit: 'max',
    });
  }

  /**
   * 위키백과 '○○의 관광지' 분류에 등록된 명소 조회.
   * 좌표 검색은 가까운 50곳만 돌려주므로 조금 떨어진 대표 명소(불국사 등)는 이 분류로 찾는다.
   */
  async function queryListedAttractions(place, overviewTitle) {
    const names = [overviewTitle, place.koName];
    if (/도$/.test(place.koName)) names.push(`${place.cleanKoName.replace(/도$/, '')}특별자치도`);
    const categories = new Set(names.filter(Boolean).map((n) => n.replace(/\s*\([^)]*\)/g, '').replace(/"/g, '')));
    for (const name of categories) {
      const pages = await queryKoWikiBySearch(
        `deepcat:"${name}의 관광지" nearcoord:${place.maxRadiusKm}km,${place.lat},${place.lon}`,
        20,
        'incoming_links_desc'
      );
      if (pages.length >= 5) return pages.map((p) => ({ ...p, isListedAttraction: true }));
    }
    return [];
  }

  async function queryWikiByGeo(endpoint, lat, lon, radius = 10000, limit = 40) {
    return fetchWikiPages(endpoint, {
      action: 'query',
      generator: 'geosearch',
      ggscoord: `${lat}|${lon}`,
      ggsradius: String(radius),
      ggslimit: String(limit),
      prop: 'extracts|pageimages|coordinates|pageviews|info|langlinks',
      inprop: 'url',
      exintro: '1',
      explaintext: '1',
      exsentences: '4',
      piprop: 'thumbnail|name',
      pithumbsize: '1200',
      pvipdays: '60',
      colimit: 'max',
      lllang: 'ko',
      lllimit: 'max',
    });
  }

  async function queryEnWikiBySearch(searchQuery, limit = 18) {
    return fetchWikiPages(API.EN_WIKI, {
      action: 'query',
      generator: 'search',
      gsrsearch: searchQuery,
      gsrlimit: String(limit),
      prop: 'extracts|pageimages|coordinates|pageviews|info|langlinks',
      inprop: 'url',
      exintro: '1',
      explaintext: '1',
      exsentences: '4',
      piprop: 'thumbnail|name',
      pithumbsize: '1200',
      pvipdays: '60',
      colimit: 'max',
      lllang: 'ko',
      lllimit: 'max',
    });
  }

  /**
   * 영문 위키 후보 중 한국어 인터위키가 있는 문서는 한국어 위키에서 전체 데이터로 업그레이드
   */
  async function upgradeEnCandidatesToKo(enPages) {
    const koTitles = enPages
      .map((p) => (Array.isArray(p.langlinks) && p.langlinks[0] ? p.langlinks[0]['*'] : null))
      .filter(Boolean);

    if (koTitles.length === 0) return [];

    const unique = [...new Set(koTitles)].slice(0, 20);
    return fetchWikiPages(API.KO_WIKI, {
      action: 'query',
      redirects: '1',
      titles: unique.join('|'),
      prop: 'extracts|pageimages|coordinates|pageviews|info',
      inprop: 'url',
      exintro: '1',
      explaintext: '1',
      exsentences: '4',
      piprop: 'thumbnail|name',
      pithumbsize: '1200',
      pvipdays: '60',
      colimit: 'max',
    });
  }

  /**
   * 후보 명소가 지명 본체인지, 비관광 문서인지 판별하고 대중 인기 점수를 계산
   */
  function evaluateCandidate(page, place, overviewTitle, isKoreanSource) {
    if (!page || page.missing !== undefined || !page.title) return null;

    const title = page.title.trim();
    const extract = (page.extract || '').replace(/\s+/g, ' ').trim();
    if (extract.length < 25) return null;

    const titleLower = title.toLowerCase();
    const selfNames = new Set(
      [place.input, place.koName, place.cleanKoName, place.enName, overviewTitle]
        .filter(Boolean)
        .map((s) => s.toLowerCase().trim())
    );

    // 지명 본체와 같거나 동음이의/목록 문서 제외
    if (selfNames.has(titleLower)) return null;
    if (title.includes('(동음이의)') || title.includes('(disambiguation)')) return null;

    // 비관광 제목/행정구역 자체/요약 제외
    if (NON_SPOT_TITLE_REGEX.test(title)) return null;
    if (ADMIN_UNIT_TITLE_REGEX.test(title)) return null;
    if (
      /(특별시|광역시|특별자치시|특별자치도|시|군|도)$/.test(title) &&
      (title.startsWith(place.cleanKoName) || /(자치단체|행정구역|행정시|광역시|특별시|도청|시청|에 있는 시이다|에 위치한 시이다)/.test(extract))
    ) {
      return null;
    }
    if (NON_SPOT_EXTRACT_REGEX.test(extract)) return null;

    // 일반 역/정거장은 관광 명소 키워드가 분명하지 않으면 제외
    if (/(역$|역 \()/.test(title) && !/(관광|명소|문화재|유적|박물관|기차마을)/.test(extract)) {
      return null;
    }

    // 좌표 기반 지리적 근접도 검사 (타지역 오매칭 방지)
    const coord = Array.isArray(page.coordinates) && page.coordinates[0] ? page.coordinates[0] : null;
    let distanceKm = null;
    if (coord && typeof coord.lat === 'number' && typeof coord.lon === 'number') {
      distanceKm = haversineKm(place.lat, place.lon, coord.lat, coord.lon);
      if (distanceKm > place.maxRadiusKm) {
        return null;
      }
    } else {
      // 좌표가 없다면 본문이나 제목에 해당 지명 이름이 언급되어야 함
      const nameToken = place.cleanKoName || place.koName;
      const enToken = (place.enName || '').toLowerCase();
      const mentionsPlace =
        title.includes(nameToken) ||
        extract.includes(nameToken) ||
        (enToken.length >= 3 && (`${title} ${extract}`).toLowerCase().includes(enToken));
      if (!mentionsPlace) return null;
    }

    // 대중 인기도 (최근 60일 페이지 조회수)
    const views = sumPageviews(page.pageviews);
    const viewScore = Math.log10(views + 10) * 18;

    // 관광 명소 관련도 점수
    const combinedText = `${title} ${extract}`;
    const tourismMatches = combinedText.match(new RegExp(TOURISM_POSITIVE_REGEX.source, 'gi')) || [];
    const uniqueMatches = new Set(tourismMatches.map((m) => m.toLowerCase()));
    const tourismScore = Math.min(uniqueMatches.size * 10, 40);

    // 관광 키워드가 전혀 없고 조회수도 낮으면 관광 명소가 아닐 확률 높음
    if (uniqueMatches.size === 0 && views < 1500) {
      return null;
    }

    // 실사 사진 보유 보너스
    const thumbUrl = page.thumbnail?.source || '';
    const pageImage = page.pageimage || '';
    const hasPhoto = isValidPhoto(thumbUrl, pageImage);
    const photoScore = hasPhoto ? 14 : 0;

    // 한국어 문서 우선 보너스 (한국어 여행 블로그 가독성)
    const langBonus = isKoreanSource ? 12 : 0;

    // 거리 보너스 (중심지와 가까울수록 소폭 가산)
    const distanceBonus = distanceKm !== null ? Math.max(0, 8 - distanceKm * 0.15) : 0;

    // 위키백과 관광지 분류에 등록된 명소 보너스
    const listedBonus = page.isListedAttraction ? 15 : 0;

    const totalScore = viewScore + tourismScore + photoScore + langBonus + distanceBonus + listedBonus;

    return {
      id: `${isKoreanSource ? 'ko' : 'en'}-${page.pageid}`,
      title,
      extract,
      views,
      score: totalScore,
      wikiUrl: page.fullurl || '',
      isKoreanSource,
      distanceKm: distanceKm !== null ? Math.round(distanceKm * 10) / 10 : null,
      coordinates: coord ? { lat: coord.lat, lon: coord.lon } : null,
      photo: hasPhoto
        ? {
            url: thumbUrl,
            fileName: pageImage,
            wikiApi: isKoreanSource ? API.KO_WIKI : API.EN_WIKI,
            sourceUrl: page.fullurl || '',
          }
        : null,
      keywords: [...uniqueMatches].slice(0, 4),
    };
  }

  /**
   * 3. Wikimedia Commons API에서 고화질 실사 사진 검색
   * @param {string} query 검색어
   * @param {Set<string>} usedUrls 중복 방지 URL 집합
   * @param {number} count 반환할 최대 사진 개수
   */
  async function searchCommonsPhotos(query, usedUrls, count = 1) {
    const data = await fetchWiki(API.COMMONS, {
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${query} filetype:bitmap`,
      gsrlimit: '10',
      prop: 'imageinfo',
      iiprop: 'url|size|mime',
      iiurlwidth: '1200',
    });

    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
    const picked = [];

    // 검색 순위(index) 순으로 정렬 후 고품질 가로형/준가로형 사진 선택
    const sorted = pages.sort((a, b) => (a.index || 99) - (b.index || 99));

    for (const p of sorted) {
      if (picked.length >= count) break;
      const info = Array.isArray(p.imageinfo) ? p.imageinfo[0] : null;
      if (!info) continue;

      const mime = (info.mime || '').toLowerCase();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;

      const url = info.thumburl || info.url || '';
      if (!isValidPhoto(url, p.title || '')) continue;
      if (usedUrls.has(url)) continue;

      const w = Number(info.width || 0);
      const h = Number(info.height || 0);
      if (w < 500 || h < 300) continue;

      const ratio = w / h;
      if (ratio < 0.55 || ratio > 2.8) continue;

      usedUrls.add(url);
      picked.push({
        url,
        width: w,
        fileName: p.title || '',
        wikiApi: API.COMMONS,
        sourceUrl: info.descriptionurl || '',
      });
    }

    return picked;
  }

  /** 'File:'·'파일:' 접두어와 밑줄 차이를 없앤 파일명 비교 키 */
  function fileKey(name) {
    const base = String(name || '').replace(/^(File|파일):/i, '').replace(/_/g, ' ').trim();
    return (base.charAt(0).toUpperCase() + base.slice(1)).normalize('NFC');
  }

  /** 위키미디어 메타데이터(HTML)에서 화면에 보이는 글자만 추출 */
  function metaText(html) {
    if (!html) return '';
    const doc = new DOMParser().parseFromString(String(html), 'text/html');
    doc.querySelectorAll('style, script, [style*="display"]').forEach((el) => el.remove());
    return doc.body.textContent.replace(/\s+/g, ' ').trim().slice(0, 160);
  }

  /** http(s) 주소만 허용 */
  function safeUrl(url) {
    try {
      const parsed = new URL(url, 'https://commons.wikimedia.org');
      return url && /^https?:$/.test(parsed.protocol) ? parsed.href : '';
    } catch (_err) {
      return '';
    }
  }

  /**
   * 사진마다 작가, 라이선스 이름·링크, 원본 파일 페이지를 채운다.
   * 문서가 속한 위키에 물으면 Commons 공유 파일과 해당 위키 전용 파일이 모두 조회된다.
   */
  async function attachPhotoLicenses(photos) {
    const pending = photos.filter((p) => p.fileName && !p.license);
    for (const wikiApi of new Set(pending.map((p) => p.wikiApi))) {
      const group = pending.filter((p) => p.wikiApi === wikiApi);
      const titles = [...new Set(group.map((p) => `File:${fileKey(p.fileName)}`))];
      const data = await fetchWiki(wikiApi, {
        action: 'query',
        titles: titles.join('|'),
        prop: 'imageinfo',
        iiprop: 'url|size|extmetadata',
        iiextmetadatafilter: 'Artist|Attribution|Credit|LicenseShortName|LicenseUrl',
      });
      const infoByFile = new Map();
      Object.values(data?.query?.pages || {}).forEach((page) => {
        if (page.imageinfo?.[0]) infoByFile.set(fileKey(page.title), page.imageinfo[0]);
      });

      group.forEach((photo) => {
        const info = infoByFile.get(fileKey(photo.fileName));
        if (!info) return;
        const meta = info.extmetadata || {};
        photo.author =
          metaText(meta.Attribution?.value) || metaText(meta.Artist?.value) || metaText(meta.Credit?.value);
        photo.license = metaText(meta.LicenseShortName?.value);
        photo.licenseUrl = safeUrl(meta.LicenseUrl?.value);
        photo.sourceUrl = safeUrl(info.descriptionurl) || photo.sourceUrl;
        photo.width = info.width;
      });
    }
  }

  /**
   * 4. 선정된 5곳 명소와 히어로 커버에 실제 여행지 사진 매칭 보장
   */
  async function enrichPhotos(place, overview, spots, existingUsedUrls = null) {
    const usedUrls = existingUsedUrls ? new Set(existingUsedUrls) : new Set();

    // 히어로 커버 사진 확보
    let coverImage = overview.coverImage;
    if (coverImage?.url) {
      usedUrls.add(coverImage.url);
    } else {
      const coverCandidates = await searchCommonsPhotos(
        `${place.enName || place.koName} skyline OR panorama OR landscape`,
        usedUrls,
        1
      );
      if (coverCandidates[0]) {
        coverImage = coverCandidates[0];
      } else {
        const fallbackCover = await searchCommonsPhotos(place.koName, usedUrls, 1);
        coverImage = fallbackCover[0] || null;
      }
    }

    // 각 명소별 사진 확인 및 부족한 명소는 Wikimedia Commons 실시간 검색
    for (const spot of spots) {
      if (spot.photo?.url && !usedUrls.has(spot.photo.url)) {
        usedUrls.add(spot.photo.url);
        continue;
      }

      // 1차: 명소명 + 지명으로 Commons 검색
      let found = await searchCommonsPhotos(`${spot.title} ${place.cleanKoName}`, usedUrls, 1);
      // 2차: 명소명 단독 검색
      if (!found[0]) {
        found = await searchCommonsPhotos(spot.title, usedUrls, 1);
      }
      if (found[0]) {
        spot.photo = found[0];
      } else {
        spot.photo = null;
      }
    }

    // 여전히 사진이 비어있는 명소가 있다면 여행지 대표 풍경 사진 풀에서 중복 없이 배정
    const missingSpots = spots.filter((s) => !s.photo);
    if (missingSpots.length > 0 || !coverImage) {
      const needed = missingSpots.length + (coverImage ? 0 : 1);
      const pool = await searchCommonsPhotos(`${place.enName || place.koName} view OR travel OR landmark`, usedUrls, needed + 3);
      let idx = 0;

      if (!coverImage && pool[idx]) {
        coverImage = pool[idx++];
      }
      for (const spot of missingSpots) {
        if (pool[idx]) {
          spot.photo = pool[idx++];
        } else if (coverImage) {
          spot.photo = { ...coverImage };
        }
      }
    }

    // 커버가 끝까지 비었다면 첫 번째 명소 사진을 커버로 사용
    if (!coverImage && spots[0]?.photo) {
      coverImage = { ...spots[0].photo };
    }

    await attachPhotoLicenses([coverImage, ...spots.map((s) => s.photo)].filter(Boolean));

    return { coverImage, spots, usedUrls };
  }

  /**
   * 전체 실시간 웹 검색 파이프라인 실행 (1탄: 인기 명소 5곳 + 추가 추천용 후보 풀 반환)
   * @param {object} place validator가 반환한 검증된 지명 객체
   * @param {(step: number, message: string) => void} onProgress 진행 콜백
   */
  async function searchDestination(place, onProgress) {
    const notify = typeof onProgress === 'function' ? onProgress : () => {};

    notify(2, `'${place.koName}'의 인기 명소 5곳을 웹에서 검색하고 있습니다...`);

    // Step A: 지명 대표 정보 + 관광지 분류 + 한국어 다중 검색 병렬 호출
    const cleanName = place.cleanKoName || place.koName;
    const overviewPromise = fetchPlaceOverview(place);
    const [overview, listed, koSearch1, koSearch2, koSearch3] = await Promise.all([
      overviewPromise,
      overviewPromise.then((o) => queryListedAttractions(place, o.title)),
      queryKoWikiBySearch(`${cleanName} 관광 명소`, 25),
      queryKoWikiBySearch(`${cleanName} 해수욕장 OR 공원 OR 박물관 OR 사찰 OR 궁 OR 유적 OR 전망대 OR 마을`, 25),
      queryKoWikiBySearch(`${cleanName} 시장 OR 거리 OR 폭포 OR 산 OR 성당 OR 타워 OR 광장 OR 섬`, 22),
    ]);

    // 관광지 분류가 없거나 부족한 지역만 좌표 주변 검색으로 보강
    const koGeo = listed.length >= 10 ? [] : await queryWikiByGeo(API.KO_WIKI, place.lat, place.lon, 10000, 50);

    const koCandidateMap = new Map();
    for (const p of [...listed, ...koSearch1, ...koSearch2, ...koSearch3, ...koGeo]) {
      if (p && p.pageid && !koCandidateMap.has(p.pageid)) {
        koCandidateMap.set(p.pageid, p);
      }
    }

    let evaluated = [];
    for (const page of koCandidateMap.values()) {
      const scored = evaluateCandidate(page, place, overview.title, true);
      if (scored) evaluated.push(scored);
    }

    // 해외 지명이거나 한국어 후보가 12개 미만이면 영문 Wikipedia로 보강 검색 (추가 추천지 확보 포함)
    const isForeign = place.countryCode && place.countryCode !== 'KR';
    if (evaluated.length < 12 || isForeign) {
      const enName = overview.enTitle || place.enName || place.koName;
      const [enSearch, enGeo] = await Promise.all([
        queryEnWikiBySearch(`${enName} tourist attraction OR landmark OR museum OR park OR temple`, 25),
        queryWikiByGeo(API.EN_WIKI, place.lat, place.lon, 10000, 45),
      ]);

      const enMap = new Map();
      for (const p of [...enSearch, ...enGeo]) {
        if (p && p.pageid && !enMap.has(p.pageid)) {
          enMap.set(p.pageid, p);
        }
      }
      const enPages = [...enMap.values()];

      // 영문 후보 중 한국어 문서가 연결된 항목을 한국어 위키에서 업그레이드
      const upgradedKoPages = await upgradeEnCandidatesToKo(enPages);
      for (const page of upgradedKoPages) {
        if (page && page.pageid && !koCandidateMap.has(page.pageid)) {
          koCandidateMap.set(page.pageid, page);
          const scored = evaluateCandidate(page, place, overview.title, true);
          if (scored) evaluated.push(scored);
        }
      }

      // 그래도 후보가 부족하면 영문 후보 자체도 추가
      if (evaluated.length < 10) {
        for (const page of enPages) {
          const scored = evaluateCandidate(page, place, overview.title, false);
          if (scored) evaluated.push(scored);
        }
      }
    }

    // 중복 제목 제거 & 점수 내림차순 정렬
    const dedupMap = new Map();
    for (const item of evaluated) {
      const key = normalizeSpotKey(item.title);
      if (!dedupMap.has(key) || dedupMap.get(key).score < item.score) {
        dedupMap.set(key, item);
      }
    }

    // 이미 고른 명소의 일부이거나 같은 곳인 문서는 제외 (예: 불국사 ↔ 경주 불국사 다보탑)
    const rankedPool = [];
    [...dedupMap.values()]
      .sort((a, b) => b.score - a.score)
      .forEach((item) => {
        const key = normalizeSpotKey(item.title);
        const overlaps = rankedPool.some((picked) => {
          const [short, long] = [key, normalizeSpotKey(picked.title)].sort((a, b) => a.length - b.length);
          return short.length >= 3 && long.includes(short);
        });
        if (!overlaps) rankedPool.push(item);
      });
    let top5 = rankedPool.slice(0, 5);

    // 극소도시 등으로 5곳 미달 시 반경 제한 완화해 한국어 검색 최상위 보충
    if (top5.length < 5) {
      const extraPages = await queryKoWikiBySearch(`${cleanName} 가볼만한 명소`, 18);
      for (const p of extraPages) {
        if (top5.length >= 5) break;
        if (!p || !p.title || !p.extract) continue;
        if (NON_SPOT_TITLE_REGEX.test(p.title) || ADMIN_UNIT_TITLE_REGEX.test(p.title)) continue;
        const key = normalizeSpotKey(p.title);
        if (dedupMap.has(key) || key === cleanName.toLowerCase()) continue;

        const thumbUrl = p.thumbnail?.source || '';
        const hasPhoto = isValidPhoto(thumbUrl, p.pageimage || '');
        const fallbackSpot = {
          id: `ko-extra-${p.pageid}`,
          title: p.title,
          extract: p.extract.replace(/\s+/g, ' ').trim(),
          views: sumPageviews(p.pageviews),
          score: 10,
          wikiUrl: p.fullurl || '',
          isKoreanSource: true,
          distanceKm: null,
          coordinates: null,
          photo: hasPhoto
            ? {
                url: thumbUrl,
                fileName: p.pageimage || '',
                wikiApi: API.KO_WIKI,
                sourceUrl: p.fullurl || '',
              }
            : null,
          keywords: [],
        };
        dedupMap.set(key, fallbackSpot);
        rankedPool.push(fallbackSpot);
        top5.push(fallbackSpot);
      }
    }

    if (top5.length === 0) {
      throw new Error(`'${place.koName}'의 추천 명소 정보를 충분히 찾지 못했습니다. 조금 더 넓은 지역명이나 대표 도시명으로 검색해 보세요.`);
    }

    notify(3, `'${place.koName}'과 추천 명소 ${top5.length}곳에 어울리는 실사 사진을 웹에서 수집하고 있습니다...`);
    const enriched = await enrichPhotos(place, overview, top5);

    const shownKeys = new Set(enriched.spots.map((s) => normalizeSpotKey(s.title)));

    return {
      place,
      overview: {
        ...overview,
        coverImage: enriched.coverImage,
      },
      spots: enriched.spots,
      candidatePool: rankedPool,
      shownKeys,
      usedPhotoUrls: enriched.usedUrls,
      round: 1,
    };
  }

  /**
   * 기존 추천한 5곳 이외에 또 다른 추천 여행지 5곳을 실시간 웹 검색으로 조회
   * @param {object} session 이전 검색 세션 상태
   * @param {(step: number, message: string) => void} onProgress 진행 콜백
   */
  async function fetchAdditionalSpots(session, onProgress) {
    const notify = typeof onProgress === 'function' ? onProgress : () => {};
    const { place, overview, candidatePool, shownKeys, usedPhotoUrls } = session;
    const cleanName = place.cleanKoName || place.koName;

    notify(2, `'${place.koName}'의 기존 추천 5곳 외에 또 다른 인기 명소 5곳을 찾고 있습니다...`);

    const poolMap = new Map();
    for (const item of candidatePool || []) {
      const key = normalizeSpotKey(item.title);
      if (!poolMap.has(key)) poolMap.set(key, item);
    }

    let remaining = [...poolMap.values()]
      .filter((item) => !shownKeys.has(normalizeSpotKey(item.title)))
      .sort((a, b) => b.score - a.score);

    // 풀에 남은 후보가 5곳 미만이면 확장 키워드로 추가 실시간 웹 검색 수행
    if (remaining.length < 5) {
      const enName = overview.enTitle || place.enName || place.koName;
      const [extraKo1, extraKo2, extraEn] = await Promise.all([
        queryKoWikiBySearch(`${cleanName} 여행지 OR 문화재 OR 산책 OR 전시관 OR 기념관 OR 사적`, 25),
        queryKoWikiBySearch(`${cleanName} 수목원 OR 정원 OR 계곡 OR 호수 OR 해안 OR 고적 OR 성곽 OR 온천`, 25),
        queryEnWikiBySearch(`${enName} sights OR heritage OR nature OR square OR monument OR garden`, 25),
      ]);

      const upgradedEnToKo = await upgradeEnCandidatesToKo(extraEn);
      for (const page of [...extraKo1, ...extraKo2, ...upgradedEnToKo]) {
        const scored = evaluateCandidate(page, place, overview.title, true);
        if (!scored) continue;
        const key = normalizeSpotKey(scored.title);
        if (!shownKeys.has(key) && (!poolMap.has(key) || poolMap.get(key).score < scored.score)) {
          poolMap.set(key, scored);
        }
      }

      remaining = [...poolMap.values()]
        .filter((item) => !shownKeys.has(normalizeSpotKey(item.title)))
        .sort((a, b) => b.score - a.score);

      // 그래도 5곳 미만이면 영문 후보도 보강
      if (remaining.length < 5) {
        for (const page of extraEn) {
          const scored = evaluateCandidate(page, place, overview.title, false);
          if (!scored) continue;
          const key = normalizeSpotKey(scored.title);
          if (!shownKeys.has(key) && !poolMap.has(key)) {
            poolMap.set(key, scored);
          }
        }
        remaining = [...poolMap.values()]
          .filter((item) => !shownKeys.has(normalizeSpotKey(item.title)))
          .sort((a, b) => b.score - a.score);
      }
    }

    const nextSpots = remaining.slice(0, 5).map((s) => ({ ...s }));
    if (nextSpots.length === 0) {
      return { hasMore: false };
    }

    notify(3, `새로 찾은 '${place.koName}' 추가 추천 명소 ${nextSpots.length}곳의 실사 사진을 수집하고 있습니다...`);
    const enriched = await enrichPhotos(place, overview, nextSpots, usedPhotoUrls);

    const nextShownKeys = new Set(shownKeys);
    enriched.spots.forEach((s) => nextShownKeys.add(normalizeSpotKey(s.title)));

    return {
      hasMore: true,
      place,
      overview: {
        ...overview,
        coverImage: enriched.coverImage || overview.coverImage,
      },
      spots: enriched.spots,
      candidatePool: [...poolMap.values()].sort((a, b) => b.score - a.score),
      shownKeys: nextShownKeys,
      usedPhotoUrls: enriched.usedUrls,
      round: (session.round || 1) + 1,
    };
  }

  return {
    searchDestination,
    fetchAdditionalSpots,
  };
})();
