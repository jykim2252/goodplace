# jangkimPlace — 실시간 웹 검색 기반 추천 여행지 블로그

일반 대중에게 인기 있는 여행지 정보를 실시간 웹 검색으로 찾아, 하루 추천 코스를 소개하는 **안내형 여행 블로그 페이지**로 만들어 주는 순수 **HTML / CSS / JavaScript** 웹 애플리케이션입니다.

## 주요 기능

1. **랜딩 페이지 지명 검색**
   - 여행하고 싶은 지명(예: `제주도`, `경주`, `부산`, `강릉`, `교토`, `파리`, `로마`)을 입력하면 즉시 탐색을 시작합니다.
   - 빠른 체험을 위한 인기 여행지 추천 칩을 제공합니다.
2. **엄격한 지명 검증 (Non-Place 차단)**
   - OpenStreetMap Nominatim 지리 API와 비지명 필터링 규칙을 결합해 **실제 지명(도시, 지역, 국가, 섬 등)**만 허용합니다.
   - `사과`, `컴퓨터`, `사랑`, `카페` 등 지명이 아닌 단어는 명확한 안내 메시지와 함께 차단합니다.
3. **대중 인기 명소 5곳 실시간 웹 검색**
   - Wikipedia 검색 API, 좌표 기반 GeoSearch API, 그리고 **실제 페이지 조회수(Pageviews)** 데이터를 결합해 대중적으로 인기 높은 대표 명소 5곳을 자동 선별합니다.
4. **여행지 실사 사진 자동 수집**
   - Wikipedia PageImages 및 Wikimedia Commons 이미지 검색 API를 통해 각 명소와 여행지에 어울리는 고화질 실제 사진을 가져옵니다.
   - 지도, 국기, 아이콘, 로고, SVG 등 비사진 이미지는 자동으로 제외합니다.
5. **안내형 여행 블로그 포스팅 자동 생성**
   - 여행지 소개, 한눈에 보는 5곳 코스 타임라인, 명소별 안내, 알고 가면 좋은 포인트, 포토 라이트박스 확대, 에필로그, 인쇄/공유 기능을 갖춘 매거진형 블로그 화면을 출력합니다.

## 프로젝트 폴더 구조

```text
goodplace/
├── index.html                          # 메인 HTML (랜딩 + 여행 블로그 뷰)
├── css/
│   ├── variables.css                   # 디자인 토큰 (색상, 타이포그래피, 간격, 그림자)
│   ├── base.css                        # 리셋 및 공통 컴포넌트 스타일
│   ├── landing.css                     # 랜딩 히어로, 검색창, 지명 경고, 로딩 스텝 UI
│   └── blog.css                        # 여행 블로그 아티클, 타임라인, 카드, 라이트박스, 인쇄 스타일
├── assets/                             # 파비콘, 공유 미리보기 이미지
├── js/
│   ├── config.js                       # API 엔드포인트, 지명 허용/차단 규칙, 추천 키워드
│   ├── validator.js                    # 다단계 지명 유효성 검증 엔진
│   ├── searchService.js                # 명소 5곳 웹 검색, 인기순 랭킹, 실사 사진 수집 엔진
│   ├── blogWriter.js                   # 검색 데이터 기반 안내형 여행 블로그 생성기
│   ├── renderer.js                     # 블로그 DOM 렌더링, 목차 스크롤, 라이트박스, 복사/인쇄
│   └── app.js                          # 애플리케이션 진입점 및 상태 관리
├── docs/
│   ├── ARCHITECTURE.md                 # 아키텍처 및 데이터 흐름 설계서
│   ├── API_SPEC.md                     # 외부 공개 웹 검색 API 명세 및 폴백 전략
│   └── CONTENT_GUIDE.md                # 여행 블로그 스토리텔링 및 품질 가이드
├── .agents/
│   ├── rules/
│   │   └── travel-blog-rules.md        # 프로젝트 전용 에이전트 규칙
│   └── skills/
│       ├── place-name-validator/       # 지명 검증 스킬
│       ├── travel-spot-web-research/   # 명소 5곳 및 사진 웹 검색 스킬
│       └── travel-blog-generator/      # 여행 블로그 생성 및 UI 렌더링 스킬
├── GEMINI.md                           # 프로젝트 루트 에이전트 지침
├── PRD.md                              # 제품 요구사항 정의서
└── README.md                           # 프로젝트 소개 문서
```

## 실행 방법

별도의 빌드 도구나 패키지 설치가 필요 없습니다.

### 방법 1: 브라우저에서 직접 열기
`index.html` 파일을 웹 브라우저(Chrome, Edge, Safari 등)로 바로 엽니다.

### 방법 2: 로컬 정적 서버로 실행 (권장)
```powershell
python -m http.server 8080
```
실행 후 브라우저에서 `http://localhost:8080` 에 접속합니다.

특정 여행지는 `?q=경주`처럼 주소로 바로 열고 공유할 수 있습니다.

## 기술 스택 및 사용 API
- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+)
- **지명 검증 & 지오코딩**: OpenStreetMap Nominatim API
- **명소 정보 & 인기도(조회수)**: Wikimedia / Wikipedia Action API (`ko.wikipedia.org`, `en.wikipedia.org`)
- **사진 검색**: Wikipedia PageImages & Wikimedia Commons API
