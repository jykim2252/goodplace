# 시스템 아키텍처 설계서 (ARCHITECTURE.md)

## 1. 전체 구조 개요

jangkimPlace는 백엔드 서버 없이 브라우저에서 직접 동작하는 **Client-Side Vanilla Web Architecture**를 채택합니다. 모든 자바스크립트 모듈은 `window.jangkimPlace` 네임스페이스로 분리되어 있어 `http://` 환경뿐 아니라 로컬 `file://` 환경에서도 CORS 모듈 제한 없이 동작합니다.

```mermaid
flowchart LR
    U[사용자 지명 입력] --> V[validator.js\n지명 유효성 검증]
    V -->|지명 아님| E[경고 배너 및 예시 안내]
    V -->|유효 지명 확인| S[searchService.js\n실시간 웹 검색]
    S --> W1[Wikipedia 검색 + GeoSearch]
    S --> W2[Pageviews 대중 인기도 랭킹]
    S --> W3[PageImages + Wikimedia Commons\n실사 사진 수집]
    W1 & W2 & W3 --> B[blogWriter.js\n1인칭 여행 블로그 스토리 생성]
    B --> R[renderer.js\n매거진형 블로그 화면 렌더링]
```

## 2. 모듈별 책임 분리

| 파일 | 역할 | 주요 기능 |
| :--- | :--- | :--- |
| `js/config.js` | 전역 설정 및 사전 | API 엔드포인트, 허용 지명 타입(`place`/`boundary`/`natural`), 비지명 차단 목록, 관광/비관광 키워드 가중치 |
| `js/validator.js` | 지명 검증기 | 입력 정규화, 비지명 사전 차단, Nominatim 지리 엔티티 검증, Wikipedia 보조 검증 |
| `js/searchService.js` | 실시간 웹 검색 엔진 | 지명 대표 정보 수집, 다중 쿼리/좌표 기반 명소 후보 추출, 조회수 기반 인기 Top 5 선정, 고화질 실사 사진 매칭 |
| `js/blogWriter.js` | 여행 블로그 작가 | 수집된 실제 사실(설명, 위치, 좌표, 거리, 출처)을 바탕으로 프롤로그, 5곳 체험기, 여행 팁, 에필로그 작성 |
| `js/renderer.js` | UI 렌더러 | 단계별 로딩 인디케이터, 블로그 HTML 생성, 스크롤 진행바, 목차 이동, 사진 라이트박스, 복사/인쇄 |
| `js/app.js` | 컨트롤러 | 폼 제출, 인기 칩 클릭, 최근 검색 기록(`localStorage`), 에러 핸들링, 화면 상태 전환 |

## 3. 지명 검증 파이프라인 (3단계)

1. **1단계: 정적 사전 및 형식 검사**
   - 공백, 1글자 무의미 문자열, 숫자·기호 전용 입력, URL, 사물/음식/감정/IT 용어 등 명백한 비지명을 즉시 차단합니다.
2. **2단계: OpenStreetMap Nominatim 지리 검증**
   - `class`가 `place`, `boundary`, `natural`, `tourism`(유명 자연/관광지)에 해당하고 `type`이 행정구역·도시·섬·국가·지역·자연지형인지 확인합니다.
   - `shop`, `amenity`, `office`, `highway`, `building` 등 일반 상점이나 건물은 지명이 아니므로 거부합니다.
   - 입력어와 반환된 지명 이름(`name`, `namedetails`, `display_name`)의 정합성을 확인해 무관한 부분 매칭을 차단합니다.
3. **3단계: Wikipedia 지리 엔티티 교차 검증**
   - 한국어 약칭(예: `제주`, `강릉`, `교토`)이나 Nominatim 일시 지연 시 한국어/영문 Wikipedia 좌표(`coordinates`) 및 지리 분류를 교차 검증합니다.

## 4. 대중 인기 명소 5곳 선별 알고리즘

후보 명소마다 다음 가중치로 종합 점수를 산출해 상위 5곳을 선정합니다.

$$\text{Score} = w_{\text{views}} \cdot \log_{10}(\text{Pageviews}_{60\text{d}} + 1) + w_{\text{tourism}} \cdot \text{TourismKeywordScore} + w_{\text{photo}} \cdot \text{HasRealPhoto} - w_{\text{penalty}} \cdot \text{NonSpotPenalty}$$

- **제외 대상**: 학교, 행정동/읍면리, 일반 인물, 역사 사건/전쟁, 기업, 방송국, 병원, 단순 교통 환승역(관광 명소 성격이 없는 경우), 지명 본체 자체.
- **우대 대상**: 해변, 공원, 궁궐, 사찰, 박물관, 미술관, 타워, 전망대, 마을, 시장, 성당, 유적지, 폭포, 산, 섬, 거리, 광장, 다리 등 대중적 관광 명소.
