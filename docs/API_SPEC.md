# 외부 웹 검색 API 명세 (API_SPEC.md)

jangkimPlace는 API 키 발급이나 백엔드 프록시 없이 브라우저에서 CORS로 직접 호출할 수 있는 공개 웹 API를 사용합니다.

## 1. OpenStreetMap Nominatim API (지명 검증 및 좌표 확보)
- **Endpoint**: `https://nominatim.openstreetmap.org/search`
- **주요 파라미터**:
  - `q`: 사용자가 입력한 지명
  - `format=jsonv2`
  - `addressdetails=1`
  - `namedetails=1`
  - `limit=6`
  - `accept-language=ko,en`
- **응답 활용**: `lat`, `lon`, `class`, `type`, `addresstype`, `importance`, `boundingbox`, `display_name`, `namedetails['name:ko']`, `namedetails['name:en']`
- **주의사항**: [이용 정책](https://operations.osmfoundation.org/policies/nominatim/)에 따라 1.1초 이상 간격으로 한 번에 1건씩 호출하고, 결과를 `localStorage`에 30일간 캐싱하며, 푸터에 © OpenStreetMap contributors를 표기합니다.

## 2. Wikipedia Action API (명소 웹 검색, 설명, 인기도, 사진)
- **Endpoints**:
  - 한국어: `https://ko.wikipedia.org/w/api.php`
  - 영어(해외 지명 보강용): `https://en.wikipedia.org/w/api.php`
- **공통 CORS 파라미터**: `format=json&origin=*`
- **주요 쿼리 패턴**:
  1. **관광 명소 텍스트 검색**: `action=query&generator=search&gsrsearch=<지명> 관광 OR 명소 OR 공원 OR 박물관 OR 해변&prop=pageimages|extracts|coordinates|pageviews|info&inprop=url&exintro=1&explaintext=1&pithumbsize=1200`
  2. **좌표 기반 주변 명소 탐색 (GeoSearch)**: `action=query&generator=geosearch&ggscoord=<lat>|<lon>&ggsradius=10000&ggslimit=40&prop=pageimages|extracts|coordinates|pageviews|info&inprop=url&exintro=1&explaintext=1&pithumbsize=1200`
  3. **지명 본문 링크 기반 대표 장소 탐색**: `action=query&titles=<지명>&prop=extracts|pageimages|coordinates|langlinks&lllang=en&pithumbsize=1600`

## 3. Wikimedia Commons API (고화질 실사 사진 보강 검색)
- **Endpoint**: `https://commons.wikimedia.org/w/api.php`
- **주요 파라미터**:
  - `action=query&format=json&origin=*`
  - `generator=search&gsrnamespace=6&gsrsearch=<명소명> <지명> filetype:bitmap&gsrlimit=8`
  - `prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1200`
- **사진 저작권 표기**: 선정된 모든 사진은 `extmetadata`의 작가, `LicenseShortName`, `LicenseUrl`과 원본 파일 페이지를 화면과 복사본에 함께 표시합니다.
- **이미지 품질 필터 규칙**:
  - MIME 타입은 `image/jpeg`, `image/png`, `image/webp`만 허용 (SVG, PDF, TIFF 제외)
  - 파일명에 `map`, `locator`, `flag`, `coat`, `logo`, `icon`, `diagram`, `emblem`, `seal`, `plan`, `chart`, `blank`가 포함되면 제외
  - 해상도 `width >= 500` 및 과도한 세로/가로 배너 비율 제외 (`aspectRatio` 0.55 ~ 2.6 권장)
