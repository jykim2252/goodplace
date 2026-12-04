# API 쿼리 및 이미지 품질 필터 레퍼런스

## 1. Wikipedia 관광 명소 검색 쿼리 템플릿

- 한국어 기본 검색 1: `${placeName} 관광 명소`
- 한국어 기본 검색 2: `${placeName} 박물관 OR 공원 OR 해변 OR 사찰 OR 전망대 OR 유적`
- 한국어 GeoSearch: `ggscoord=${lat}|${lon}&ggsradius=10000&ggslimit=40`
- 영문 보강 검색: `${enPlaceName} tourist attraction OR landmark OR park OR museum`

## 2. 비관광 문서 제외 패턴 (Title / Extract)

- 행정구역: `^(.*)(특별시|광역시|특별자치시|특별자치도|자치구|행정동|법정동)$`, `의 행정구역`, `의 역사`, `의 교통`, `의 지리`, `의 인구`, `목록`
- 교육/기관/인물: `초등학교`, `중학교`, `고등학교`, `대학교`, `경찰서`, `소방서`, `우체국`, `보건소`, `세무서`, `출신`, `태어난`, `정치인`, `배우`, `가수`, `축구 선수`, `야구 선수`
- 사건/전쟁: `전투`, `사건`, `참사`, `선거`, `지진`, `태풍`, `화재`, `시위`

## 3. 비사진 이미지 차단 패턴 (URL / Filename)

다음 패턴이 파일명 또는 URL에 포함되면 여행 사진으로 사용하지 않습니다:
`\.svg`, `\.pdf`, `\.tif`, `map`, `locator`, `location`, `flag`, `coat_of_arms`, `emblem`, `logo`, `icon`, `symbol`, `seal`, `diagram`, `chart`, `blank`, `stub`, `question`, `wikivoyage`, `commons-logo`, `red_pog`, `bullseyes`, `pushpin`
