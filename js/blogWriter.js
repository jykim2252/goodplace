/**
 * jangkimPlace 체험형 여행 블로그 생성기 (blogWriter.js)
 * - 실시간 웹 검색으로 수집된 지명 및 인기 명소 5곳 데이터를
 *   직접 다녀온 여행 작가의 1인칭 블로그 에세이로 구성한다.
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
      const hasBatchim = (lastCode - 0xac00) % 28 !== 0;
      return hasBatchim ? withBatchim : withoutBatchim;
    }
    return withoutBatchim;
  }

  /** 하루 여행 동선별 시간대 및 감성 테마 */
  const COURSE_SLOTS = [
    {
      badge: 'SPOT 01 · 오전의 시작',
      timeSlot: '09:30 AM',
      mood: '첫 발걸음을 여는 대표 랜드마크',
      opener: (place, spot) =>
        `${place} 여행의 첫 코스로 가장 먼저 발걸음을 옮긴 곳은 단연 '${spot}'${josa(spot, '이었/였')}습니다. 이른 아침 공기를 마시며 도착하자, 이곳이 왜 수많은 여행자들의 필수 코스로 손꼽히는지 단번에 실감이 났습니다.`,
      reflection: (spot) =>
        `사진으로만 보던 풍경을 눈앞에서 직접 마주하니 여행이 비로소 시작되었다는 설렘이 밀려왔습니다. 여유롭게 천천히 걸으며 ${spot}의 첫인상을 온전히 눈에 담아 보았습니다.`,
      tip: '오전 일찍 방문하면 비교적 한적한 분위기 속에서 대표 포토 스팟을 여유롭게 감상할 수 있습니다.',
    },
    {
      badge: 'SPOT 02 · 한낮의 산책',
      timeSlot: '11:30 AM',
      mood: '지역의 매력이 깊어지는 핵심 명소',
      opener: (place, spot) =>
        `첫 번째 코스의 여운을 안고 다음으로 향한 곳은 '${spot}'입니다. ${place}만의 고유한 색깔과 분위기가 고스란히 배어 있어 발걸음을 늦추게 만드는 매력이 가득했습니다.`,
      reflection: (spot) =>
        `주변을 거닐며 곳곳의 디테일을 살피다 보니 시간이 훌쩍 지나갔습니다. ${spot}${josa(spot, '은/는')} 잠시 멈춰 서서 그 지역의 숨결을 느껴 보기에 더없이 좋은 공간이었습니다.`,
      tip: '가볍게 둘러보는 데 그치지 말고 주변 산책로와 안내 표지판을 함께 살펴보면 장소의 매력이 배가됩니다.',
    },
    {
      badge: 'SPOT 03 · 오후의 발견',
      timeSlot: '02:00 PM',
      mood: '오후 햇살 아래 빛나는 인기 스팟',
      opener: (_place, spot) =>
        `점심 식사 후 한결 가벼워진 발걸음으로 찾아간 세 번째 목적지는 '${spot}'${josa(spot, '이었/였')}습니다. 활기찬 오후의 공기 속에서 현지인과 여행객들이 어우러진 생동감 넘치는 풍경이 펼쳐졌습니다.`,
      reflection: (spot) =>
        `잠시 벤치에 앉아 풍경을 바라보는 것만으로도 충분히 힐링이 되는 순간이었습니다. ${spot}에서의 시간은 이번 여행에서 손꼽히는 하이라이트로 남았습니다.`,
      tip: '햇살이 가장 풍부한 오후 시간대에 방문하면 선명하고 화사한 여행 인생샷을 남기기 좋습니다.',
    },
    {
      badge: 'SPOT 04 · 해 질 녘 감성',
      timeSlot: '04:30 PM',
      mood: '하루의 결이 깊어지는 추천 명소',
      opener: (place, spot) =>
        `오후의 빛이 서서히 부드러워질 무렵, 네 번째 코스인 '${spot}'에 도착했습니다. ${place}${josa(place, '을/를')} 찾는 대중들이 왜 이곳을 꾸준히 사랑하는지 현장의 분위기만으로도 충분히 납득이 되었습니다.`,
      reflection: (spot) =>
        `조금씩 바뀌어 가는 하늘빛과 어우러진 ${spot}의 풍경은 오래도록 기억에 남을 만큼 인상적이었습니다. 바쁜 일상에서 잠시 벗어나 온전한 쉼표를 찍는 기분이 들었습니다.`,
      tip: '해 질 무렵까지 조금 여유 있게 머무르면 낮과 저녁 사이의 다채로운 분위기를 모두 즐길 수 있습니다.',
    },
    {
      badge: 'SPOT 05 · 여행의 피날레',
      timeSlot: '06:30 PM',
      mood: '여운을 완성하는 마지막 하이라이트',
      opener: (place, spot) =>
        `알찼던 ${place} 여정의 대미를 장식하기 위해 마지막으로 들른 곳은 '${spot}'입니다. 하루 동안 쌓인 여행의 기억을 차분히 되새기며 마무리하기에 더할 나위 없는 선택이었습니다.`,
      reflection: (spot) =>
        `하루의 끝자락에서 마주한 ${spot}의 정취 덕분에 이번 여행이 한 편의 영화처럼 완성된 기분이었습니다. 다시 이곳을 찾게 된다면 꼭 한 번 더 들르고 싶은 장소입니다.`,
      tip: '일정의 마지막 코스로 배치해 인근 먹거리나 야경과 함께 여유롭게 여행을 마무리해 보세요.',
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
    if (!views || views < 500) return '현지 추천 인기 스팟';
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
      ? `${placeName} 추가 추천지 ${round}탄, 또 다른 인기 명소 ${spotCount}곳 여행기`
      : `${placeName}, 직접 걸어보고 담아온 많은 사람들이 좋아하는 장소 명소 ${spotCount}곳 여행기`;
    const subtitle = isAdditional
      ? `앞서 추천한 5곳 외에 새롭게 발굴한 ${placeName}의 또 다른 핫플레이스 ${spotCount}곳을 안내해 드립니다`
      : `그 곳의 핫플레이스를 안내해 드립니다 — 첫 발걸음부터 여운 가득한 마지막 코스까지`;

    const overviewClean = cleanExtract(overview.summary, 340);
    const prologueIntro = isAdditional
      ? `첫 번째 여정에 이어 이번에는 ${placeName}에서 미처 다 담지 못했던 또 다른 매력적인 공간들을 찾아 나섰습니다. 앞서 소개한 5곳을 제외하고, 현지인과 여행객 모두에게 꾸준히 사랑받는 ${placeName}의 추가 추천 명소 ${spotCount}곳을 새롭게 걸어 보았습니다.`
      : `설레는 마음을 안고 ${placeName}에 도착했을 때, 가장 먼저 느껴진 것은 이곳만의 뚜렷한 공기와 분위기였습니다. 이번 여정은 많은 사람들이 좋아하는 장소 명소 ${spotCount}곳을 하루 코스로 직접 따라 걸으며 기록한 여행 블로그입니다.`;
    const prologueContext =
      overviewClean ||
      `${placeName}${josa(placeName, '은/는')} 다채로운 볼거리와 특유의 지역 정취가 어우러져 사계절 내내 여행객들의 발길이 이어지는 매력적인 여행지입니다.`;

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
    const epilogue = `${spotNamesSummary}까지 총 ${spotCount}곳을 차례로 둘러보고 나니, ${placeName}${josa(placeName, '이라는/라는')} 지명이 왜 수많은 사람들의 여행 버킷리스트에 오르는지 마음 깊이 공감할 수 있었습니다. 하루라는 시간이 짧게 느껴질 만큼 다채로운 장면을 선물해 준 ${placeName} 여행, 다음에는 조금 더 천천히 머물며 골목마다 숨겨진 또 다른 이야기도 만나 보고 싶습니다.`;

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
