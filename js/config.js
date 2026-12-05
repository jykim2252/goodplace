/**
 * jangkimPlace 전역 설정, API 엔드포인트, 지명 검증 및 명소 필터링 규칙
 */
window.jangkimPlace = window.jangkimPlace || {};

window.jangkimPlace.Config = {
  /** 모바일 통신이 끊겨도 화면이 멈추지 않도록 10초 뒤 요청을 취소하는 fetch */
  fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 10000);
    return fetch(url, { ...options, signal: controller.signal });
  },

  API: {
    NOMINATIM: 'https://nominatim.openstreetmap.org/search',
    KO_WIKI: 'https://ko.wikipedia.org/w/api.php',
    EN_WIKI: 'https://en.wikipedia.org/w/api.php',
    COMMONS: 'https://commons.wikimedia.org/w/api.php',
  },

  /** 랜딩 페이지 빠른 체험용 추천 지명 */
  POPULAR_PLACES: [
    '제주도',
    '경주',
    '부산',
    '강릉',
    '여수',
    '전주',
    '교토',
    '파리',
    '로마',
    '방콕',
  ],

  /** 허용되는 OpenStreetMap Nominatim 지명 클래스 및 타입 */
  ALLOWED_PLACE_CLASSES: new Set(['place', 'boundary', 'natural']),

  ALLOWED_PLACE_TYPES: new Set([
    'country',
    'state',
    'region',
    'province',
    'county',
    'city',
    'town',
    'village',
    'municipality',
    'borough',
    'district',
    'suburb',
    'quarter',
    'island',
    'archipelago',
    'peninsula',
    'administrative',
    'national_park',
    'protected_area',
    'mountain',
    'peak',
    'valley',
    'bay',
    'coast',
    'lake',
    'beach',
    'cape',
    'volcano',
    'glacier',
  ]),

  /** 지명이 아닌 일반 시설/상호 클래스 (무조건 차단) */
  BLOCKED_OSM_CLASSES: new Set([
    'shop',
    'amenity',
    'office',
    'craft',
    'building',
    'highway',
    'railway',
    'public_transport',
    'aeroway',
    'man_made',
    'emergency',
    'healthcare',
    'power',
    'telecom',
    'club',
  ]),

  /** 명백한 비지명 일반 명사 차단 사전 */
  NON_PLACE_BLOCKLIST: new Set([
    '사과', '바나나', '포도', '딸기', '수박', '오렌지', '복숭아', '망고', '레몬', '체리',
    '김치', '김치찌개', '된장찌개', '비빔밥', '불고기', '떡볶이', '라면', '치킨', '피자', '햄버거', '초밥', '파스타', '커피', '아메리카노', '라떼', '빵', '케이크', '음식', '맛집', '식당', '카페',
    '컴퓨터', '노트북', '스마트폰', '핸드폰', '아이폰', '갤럭시', '키보드', '마우스', '모니터', '텔레비전', '냉장고', '세탁기', '자동차', '자전거', '비행기', '기차', '버스', '지하철', '책상', '의자', '침대', '가방', '신발', '옷', '안경', '시계', '연필', '책',
    '사랑', '행복', '슬픔', '기쁨', '우정', '희망', '꿈', '인생', '시간', '마음', '기분', '생각', '자유', '평화', '성공', '공부', '일상', '여행', '여행지', '관광지', '어디', '추천', '아무데나', '아무곳', '여기', '저기', '거기', '집', '회사', '학교', '병원', '약국', '은행', '마트', '편의점', '화장실',
    '고양이', '강아지', '개', '호랑이', '사자', '코끼리', '토끼', '새', '물고기', '곰', '판다', '펭귄', '공룡', '동물', '식물', '꽃', '나무',
    '사람', '남자', '여자', '아이', '학생', '선생님', '의사', '개발자', '엔지니어', '작가', '가수', '배우', '대통령', '친구', '가족', '엄마', '아빠',
    '파이썬', '자바', '자바스크립트', '코딩', '프로그래밍', '인공지능', '웹사이트', '블로그', '인터넷', '게임', '영화', '음악', '노래', '드라마', '소설', '만화', '유튜브', '구글', '네이버', '카카오', '삼성', '애플', '스타벅스', '맥도날드', '나이키',
    '테스트', '안녕', '안녕하세요', '반가워', '하이', '헬로', 'test', 'hello', 'world', 'apple', 'banana', 'computer', 'love', 'cat', 'dog', 'coffee', 'pizza', 'car', 'book', 'music', 'movie', 'game', 'phone', 'food', 'travel', 'place', 'asdf', 'qwer', 'zxcv',
  ]),

  /** Wikipedia 요약문에서 실제 지명/지리 엔티티임을 시사하는 패턴 */
  WIKI_GEO_POSITIVE_REGEX:
    /(특별시|광역시|특별자치시|특별자치도|자치시|자치도|도시|수도|국가|나라|지방|지역|행정구역|자치구|기초자치단체|광역자치단체|도\(道\)|시\(市\)|군\(郡\)|현\(縣\)|부\(府\)|주\(州\)|성\(省\)|섬|군도|제도|반도|해안|휴양지|관광\s*도시|항구\s*도시|역사\s*도시|고도\(古都\)|국립공원|산맥|호수|에\s*위치한\s*(도시|지역|섬|마을|나라|국가|주|현|시|군|자치단체)|is a (city|town|country|island|region|province|state|municipality|prefecture|capital|commune|county|district|village|resort|archipelago))/i,

  /** Wikipedia 요약문에서 지명이 아닌 일반 사물/개념/인물임을 시사하는 패턴 */
  WIKI_NON_GEO_REGEX:
    /(과일|열매|채소|음식|요리|음료|포유류|조류|파충류|어류|곤충|동물|식물|수목|꽃|소프트웨어|프로그래밍\s*언어|운영\s*체제|컴퓨터|전자\s*제품|감정|심리|개념|철학|직업|기업|주식회사|브랜드|영화|드라마|텔레비전\s*프로그램|노래|음반|싱글|소설|만화|비디오\s*게임|대한민국의\s*(가수|배우|정치인|축구|야구|방송인|기업인|작가)|미국의\s*(가수|배우|정치인|기업)|일본의\s*(가수|배우|만화|애니메이션))/i,

  /** 관광 명소 가산점 키워드 */
  TOURISM_POSITIVE_REGEX:
    /(관광|명소|랜드마크|유적|사적|국보|보물|세계유산|세계문화유산|유네스코|해수욕장|해변|비치|공원|궁궐|궁전|왕궁|사찰|절|사원|신사|박물관|미술관|기념관|전시관|타워|전망대|성당|대성당|교회|성곽|요새|고성|성\(城\)|마을|한옥마을|벽화마을|시장|전통시장|광장|다리|대교|폭포|오름|계곡|동굴|호수|저수지|수목원|정원|식물원|동물원|수족관|아쿠아리움|케이블카|거리|골목|산책로|둘레길|올레|야경|해안|절벽|등대|온천|테마파크|놀이공원|유원지|문화재|서원|향교|왕릉|고분|항구|선착장|분수|개선문|오페라|운하|섬|국립공원|도립공원|해상공원|스카이워크|출렁다리|museum|park|palace|temple|shrine|beach|tower|castle|cathedral|basilica|bridge|square|plaza|market|garden|waterfall|island|landmark|monument|memorial|historic|heritage|observatory|aquarium|zoo|street|district|quarter|promenade|harbor|harbour|pier|sanctuary|fortress|citadel|ruins)/i,

  /** 관광 명소가 아닌 문서 제목/요약 차단 패턴 */
  NON_SPOT_TITLE_REGEX:
    /(초등학교|중학교|고등학교|대학교|대학원|전문대학|유치원|경찰서|소방서|우체국|보건소|세무서|지방법원|검찰청|교도소|구치소|구청|시청|군청|도청|읍사무소|면사무소|주민센터|행정복지센터|방송국|방송본부|신문사|일보|의료원|대학병원|종합병원|장례식장|화장장|산업단지|농공단지|아파트|주공|아이파크|래미안|푸르지오|힐스테이트|롯데캐슬|더샵|이편한세상|주상복합|오피스텔|경마장|경마공원|렛츠런|러브랜드|성박물관|변전소|정수장|하수처리|의 역사|의 행정구역|의 교통|의 지리|의 인구|의 기후|의 경제|의 정치|의 교육|의 문화|목록|분류:|틀:|선거구|전투|사건|참사|항쟁|폭동|시위|지진|태풍|화재|축구단|야구단|농구단|배구단|FC$|SC$|유나이티드|공항$|고속도로|국도 제|지방도 제|IC$|JC$|휴게소|터미널$|시외버스|고속버스|정류장|학교법인|주식회사|은행$|철도 노선|도시철도|지하철 \d|호선|list of|history of|geography of|demographics of|mayor of|election|airport|railway station|metro station|subway station|university|high school|hospital|football club|f\.c\.|battle of|siege of)/i,

  /** 행정구역 전용 제목 필터 (예: "강남구", "연제구", "해운대구", "성산읍" 등) */
  ADMIN_UNIT_TITLE_REGEX:
    /^.{1,10}(특별시|광역시|특별자치시|특별자치도|자치구|행정동|법정동|읍|면|리)$/,

  /** 인물/사건/기업 문서 요약 필터 */
  NON_SPOT_EXTRACT_REGEX:
    /(은 대한민국의 (정치인|가수|배우|코미디언|방송인|축구|야구|농구|배구|기업인|작가|소설가|시인|감독|군인|독립운동가|학자|교수|언론인)|는 대한민국의 (정치인|가수|배우|코미디언|방송인|축구|야구|기업인|작가|감독|군인|학자)|출생.*사망|태어난.*출신|에 설립된 (기업|회사|학교|대학교|방송국|신문사)|에서 발생한 (사건|사고|지진|화재|전투|참사)|주상복합\s*(아파트|단지)|초고층\s*(아파트|주거)|경마\s*(공원|장)|행정구역이다|법정동이다|행정동이다|기초자치단체이다|광역자치단체이다|자치구이다|선거구이다|is a (politician|singer|actor|actress|footballer|company|corporation|school|university|hospital|railway station|metro station|ward of|district of|municipality in|residential|apartment))/i,

  /** 사진으로 부적합한 파일명 패턴 (지도, 국기, 로고, 아이콘, 벡터 등 - 파일명에만 적용) */
  BAD_IMAGE_REGEX:
    /(\.svg(\?|$)|\.pdf(\?|$)|\.tif(\?|$)|\.tiff(\?|$)|\.ogg(\?|$)|\.ogv(\?|$)|\.webm(\?|$)|\.gif(\?|$)|(^|[_\-\s/])map([_\-\s.]|$)|locator|location[_\s-]?map|flag[_\s-]?of|coat[_\s-]?of[_\s-]?arms|emblem|crest|logo|icon|symbol|seal[_\s-]?of|diagram|chart|graph|blank|stub|question[_\s-]?book|commons-logo|wikipedia-logo|wikimedia-logo|wikivoyage|red[_\s-]?pog|blue[_\s-]?pog|bullseye|pushpin|signature|autograph|blueprint|floorplan|floor[_\s-]?plan|plan[_\s-]?de|karte|carte|mapa|행정구역|지도|기장|문장|휘장|국기|로고|도표|배치도|노선도)/i,
};
