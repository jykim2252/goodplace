/**
 * jangkimPlace 안내형 여행 블로그 생성기 (blogWriter.js)
 * - 실시간 웹 검색으로 수집된 지명 및 인기 명소 5곳 데이터를
 *   추천 코스를 소개하는 안내형 글로 구성한다. (방문 체험처럼 쓰지 않는다)
 */
window.jangkimPlace = window.jangkimPlace || {};

window.jangkimPlace.BlogWriter = (function () {
  /**
   * 한국어 받침(종성) 유무에 따른 자연스러운 조사 선택
   * @param {string} word 대상 단어
   * @param {string} pair '을/를' | '이/가' | '은/는' | '과/와' | '이라는/라는' | '이었/였'
   */
  function josa(word, pair) {
    const [withBatchim, withoutBatchim] = pair.split('/');
    const cleaned = String(word || '').replace(/[\s)'"」』\]]+$/g, '');
    if (!cleaned) return withoutBatchim;
    const lastCode = cleaned.charCodeAt(cleaned.length - 1);
    if (lastCode >= 0xac00 && lastCode <= 0xd7a3) {
      // 'ㄹ' 받침 뒤에는 '로'를 쓴다 (예: 서울로)
      if (pair === '으로/로' && (lastCode - 0xac00) % 28 === 8) return withoutBatchim;
      const hasBatchim = (lastCode - 0xac00) % 28 !== 0;
      return hasBatchim ? withBatchim : withoutBatchim;
    }
    return withoutBatchim;
  }

  /** 방문기로 오해되지 않도록 화면과 복사본에 항상 함께 표시하는 안내 */
  const AUTO_NOTICE =
    '자동 생성된 추천 코스이며 실제 방문기가 아닙니다. 추천 시간은 예시이므로 운영 시간과 휴무일은 방문 전에 확인해 주세요.';

  /** 하루 여행 동선별 시간대와 안내 문구 (수집한 정보에 없는 사실은 쓰지 않는다) */
  const COURSE_SLOTS = [
    {
      badge: 'SPOT 01 · 오전의 시작',
      timeSlot: '오전 9:30',
      mood: '하루를 여는 첫 코스',
      opener: (place, spot) =>
        `${place} 하루 코스의 첫 번째 추천 장소는 '${spot}'입니다. 일정이 여유로운 오전에 먼저 둘러보는 순서로 구성했습니다.`,
      reflection: (spot) =>
        `위키백과에서 ${spot}의 배경을 미리 읽어 두면 현장에서 볼거리를 찾기 쉽습니다.`,
      tip: '첫 코스인 만큼 개장 시간과 교통편을 전날 미리 확인해 두세요.',
    },
    {
      badge: 'SPOT 02 · 한낮의 산책',
      timeSlot: '오전 11:30',
      mood: '점심 전에 들르는 코스',
      opener: (place, spot) =>
        `두 번째 추천 장소는 '${spot}'입니다. ${place}에서 점심 식사 전에 들르기 좋도록 배치했습니다.`,
      reflection: (spot) =>
        `${spot}${josa(spot, '을/를')} 둘러본 뒤 근처에서 점심 식사를 하면 이동 시간을 줄일 수 있습니다.`,
      tip: '안내 표지판이나 해설 프로그램이 있는지 먼저 확인해 보세요.',
    },
    {
      badge: 'SPOT 03 · 오후의 발견',
      timeSlot: '오후 2:00',
      mood: '점심 후에 이어 가는 코스',
      opener: (_place, spot) =>
        `점심 식사 후에는 세 번째 추천 장소인 '${spot}'${josa(spot, '으로/로')} 이동하는 일정을 추천합니다.`,
      reflection: (spot) =>
        `오후 일정에 여유가 있다면 ${spot}에 머무는 시간을 조금 더 넉넉하게 잡아도 좋습니다.`,
      tip: '야외에서 걷는 구간이 있을 수 있으니 날씨에 맞는 옷과 물을 준비하세요.',
    },
    {
      badge: 'SPOT 04 · 늦은 오후',
      timeSlot: '오후 4:30',
      mood: '늦은 오후에 들르는 코스',
      opener: (place, spot) =>
        `네 번째 추천 장소는 '${spot}'입니다. ${place} 일정의 후반부인 늦은 오후에 방문하는 순서로 구성했습니다.`,
      reflection: (spot) =>
        `입장 마감이 이른 곳이라면 ${spot}${josa(spot, '을/를')} 앞 순서로 옮겨 일정을 조정해 보세요.`,
      tip: '실내 시설은 폐장 전에 입장이 마감될 수 있으니 마감 시간을 확인하세요.',
    },
    {
      badge: 'SPOT 05 · 하루의 마무리',
      timeSlot: '오후 6:30',
      mood: '하루를 마무리하는 코스',
      opener: (place, spot) =>
        `${place} 하루 코스의 마지막 추천 장소는 '${spot}'입니다. 저녁 식사와 함께 일정을 마무리하는 순서로 배치했습니다.`,
      reflection: (spot) =>
        `저녁 방문이 어려운 곳이라면 ${spot}${josa(spot, '을/를')} 다음 날 오전 일정으로 옮기는 것도 방법입니다.`,
      tip: '저녁에도 입장할 수 있는지, 돌아가는 교통편이 있는지 미리 확인하세요.',
    },
  ];

  /**
   * 오늘 날짜를 한국어 블로그 형식으로 포맷
   */
  function formatKoreanDate(date = new Date()) {
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    return `${y}년 ${m}월 ${d}일`;
  }

  /**
   * 요약 텍스트를 자연스러운 2~3문장으로 정돈
   */
  function cleanExtract(text, maxLen = 320) {
    if (!text) return '';
    const trimmed = text.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
    if (trimmed.length <= maxLen) return trimmed;
    const sliced = trimmed.slice(0, maxLen);
    const lastPeriod = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf('다.'));
    return lastPeriod > 80 ? sliced.slice(0, lastPeriod + 1) : `${sliced}...`;
  }

  /**
   * 명소 키워드 기반 맞춤 카테고리 라벨 생성
   */
  function inferSpotCategory(spot) {
    const title = spot.title || '';
    const text = `${title} ${spot.extract || ''}`;
    if (/(사찰|불교|사원|신사|데라$|지$|궁궐|궁전|왕궁|유적|사적|국보|보물|고분|왕릉|성곽|문화재|성당|세계유산|유네스코|첨성대|석굴암|불국사|temple|shrine|palace|castle|cathedral|heritage)/i.test(text)) {
      return '역사 · 문화유산';
    }
    if (/(박물관|미술관|기념관|전시관|museum|gallery)/i.test(text)) return '전시 · 예술 공간';
    if (/(해수욕장|해변|바다|해안|섬|항구|오륙도|beach|island)/i.test(text)) return '바다 · 자연 풍경';
    if (/(타워|전망대|스카이|야경|다리|대교|tower|bridge|observatory)/i.test(text)) return '랜드마크 · 전망';
    if (/(시장|거리|골목|광장|마을|한옥|market|street|square|village)/i.test(text)) return '거리 · 로컬 감성';
    if (/(공원|산|폭포|계곡|호수|정원|수목원|오름|park|mountain|garden|lake)/i.test(text)) return '공원 · 힐링 산책';
    return '대중 인기 명소';
  }

  /**
   * 조회수를 읽기 쉬운 인기도 배지 문구로 변환
   */
  function formatPopularityLabel(views) {
    if (!views || views < 500) return '추천 명소';
    if (views >= 100000) return `초인기 랜드마크 · 최근 조회 ${(views / 10000).toFixed(1)}만+`;
    if (views >= 10000) return `대중 인기 명소 · 최근 조회 ${(views / 10000).toFixed(1)}만+`;
    return `인기 여행 스팟 · 최근 조회 ${views.toLocaleString('ko-KR')}+`;
  }

  /**
   * 수집된 검색 결과로 완성된 블로그 아티클 모델 생성
   * @param {{ place: object, overview: object, spots: Array, round?: number }} searchResult
   */
  function composeBlogPost(searchResult) {
    const { place, overview, spots, round = 1 } = searchResult;
    const placeName = place.koName || place.input;
    const regionSub = place.country && place.country !== placeName ? `${place.country} · ${placeName}` : placeName;

    const spotCount = spots.length;
    const isAdditional = round > 1;
    const title = isAdditional
      ? `${placeName} 추가 추천지 ${round}탄, 또 다른 인기 명소 ${spotCount}곳`
      : `${placeName} 하루 추천 코스, 인기 명소 ${spotCount}곳`;
    const subtitle = isAdditional
      ? `앞서 추천한 곳 외에 ${placeName}의 또 다른 명소 ${spotCount}곳을 안내해 드립니다`
      : `${placeName}의 인기 명소를 오전부터 저녁까지 하루 동선으로 안내해 드립니다`;

    const overviewClean = cleanExtract(overview.summary, 340);
    const prologueIntro = isAdditional
      ? `앞서 소개한 명소를 제외하고, ${placeName}에서 함께 둘러보기 좋은 명소 ${spotCount}곳을 추가로 골랐습니다.`
      : `${placeName}에서 많은 사람들이 찾아보는 명소 ${spotCount}곳을 위키백과 조회수와 관광 정보를 바탕으로 골라 하루 코스로 정리했습니다.`;
    const prologueContext =
      overviewClean ||
      `${placeName}${josa(placeName, '은/는')} 아래 명소들을 중심으로 둘러볼 수 있는 여행지입니다.`;

    const startOffset = (round - 1) * 5;
    const entries = spots.map((spot, idx) => {
      const slot = COURSE_SLOTS[idx] || COURSE_SLOTS[COURSE_SLOTS.length - 1];
      const category = inferSpotCategory(spot);
      const cleanDesc = cleanExtract(spot.extract, 380);
      const displayNum = startOffset + idx + 1;
      const badgeLabel = isAdditional
        ? `추가 추천 ${String(displayNum).padStart(2, '0')} · ${slot.badge.split('·')[1]?.trim() || '추천 코스'}`
        : slot.badge;

      return {
        index: displayNum,
        orderInBatch: idx + 1,
        anchorId: `spot-${displayNum}`,
        badge: badgeLabel,
        timeSlot: slot.timeSlot,
        mood: slot.mood,
        category,
        title: spot.title,
        popularityLabel: formatPopularityLabel(spot.views),
        distanceLabel:
          spot.distanceKm !== null ? `${placeName} 중심지에서 약 ${spot.distanceKm}km` : `${placeName} 대표 권역`,
        photo: spot.photo,
        storyOpening: slot.opener(placeName, spot.title),
        factHighlight: cleanDesc,
        storyClosing: slot.reflection(spot.title),
        travelTip: slot.tip,
        wikiUrl: spot.wikiUrl,
        isKoreanSource: spot.isKoreanSource,
      };
    });

    const spotNamesSummary = entries.map((e) => e.title).join(', ');
    const epilogue = `이번 ${placeName} 추천 코스는 ${spotNamesSummary}까지 모두 ${spotCount}곳입니다. 방문 순서는 예시이므로 이동 거리와 운영 시간에 맞춰 자유롭게 바꿔 보세요.`;

    const tags = [
      `#${placeName}여행`,
      `#${placeName}가볼만한곳`,
      `#${placeName}핫플레이스`,
      ...(isAdditional ? [`#${placeName}추가추천지`] : []),
      ...entries.slice(0, 3).map((e) => `#${e.title.replace(/\s+/g, '')}`),
      '#jangkimPlace',
    ];

    // 예상 읽기 시간 계산
    const totalChars =
      prologueIntro.length +
      prologueContext.length +
      epilogue.length +
      entries.reduce((sum, e) => sum + e.storyOpening.length + e.factHighlight.length + e.storyClosing.length, 0);
    const readMinutes = Math.max(3, Math.round(totalChars / 450));

    return {
      round,
      isAdditional,
      placeName,
      regionSub,
      coordinatesText: `${place.lat.toFixed(4)}°N, ${place.lon.toFixed(4)}°E`,
      publishedDate: formatKoreanDate(),
      readMinutes,
      title,
      subtitle,
      notice: AUTO_NOTICE,
      coverImage: overview.coverImage,
      overviewWikiUrl: overview.wikiUrl,
      prologueIntro,
      prologueContext,
      entries,
      epilogue,
      tags,
    };
  }

  return {
    composeBlogPost,
  };
})();
