---
name: place-name-validator
description: >-
  여행지 입력값이 실제 지명(국가, 도시, 지역, 행정구역, 섬, 자연 지명)인지 검증하고,
  사물·음식·상호·추상명사 등 지명이 아닌 입력을 차단하는 규칙을 유지·개선할 때 사용합니다.
---

# 지명 유효성 검증 스킬 (Place Name Validator)

이 스킬은 jangkimPlace 웹 블로그에서 **지명이 아닌 단어가 여행 장소로 입력되는 것을 원천 차단**하는 검증 절차와 유지보수 기준을 정의합니다.

## 검증 파이프라인

1. **1차 입력 형식 및 비지명 사전 필터 (`js/config.js`, `js/validator.js`)**
   - 공백, 숫자만, 특수문자만, 1글자 무의미 문자, URL/이메일 형태를 즉시 차단합니다.
   - 일반 사물, 음식, 동물, 감정, 기술 용어 등 비지명 차단 사전(`NON_PLACE_BLOCKLIST`)에 해당하는 입력을 즉시 거절합니다.
2. **2차 OpenStreetMap Nominatim 실시간 지리 검증**
   - `https://nominatim.openstreetmap.org/search?q=<query>&format=jsonv2&addressdetails=1&namedetails=1&limit=6&accept-language=ko,en`을 호출합니다.
   - 결과 중 **허용 지명 클래스/타입**만 통과시킵니다:
     - `class === 'place'`: `country`, `state`, `region`, `province`, `county`, `city`, `town`, `village`, `island`, `archipelago`, `municipality`, `borough`, `district`, `suburb`, `quarter`, `peninsula` 등
     - `class === 'boundary'`: `administrative`, `national_park`, `protected_area`
     - `class === 'natural'`: `island`, `peninsula`, `mountain`, `peak`, `bay`, `lake`, `coast`, `valley`
   - **차단 대상**: `shop`, `amenity`, `office`, `craft`, `building`, `highway`, `railway`, `brand` 등 지명이 아닌 상점·건물·도로는 통과시키지 않습니다.
   - **이름 일치도 검사**: 입력어가 반환된 지명의 실제 이름(`name`, `namedetails`, `display_name` 첫 항목)과 유의미하게 일치하는지 검증해 엉뚱한 부분 매칭을 방지합니다.
3. **3차 Wikipedia 지리 엔티티 보조 검증**
   - Nominatim이 일시적으로 응답하지 않거나 한국어 약칭이 모호할 때, `ko.wikipedia.org` API의 `coordinates`와 요약문 내 지리 키워드(도시, 국가, 섬, 광역시, 특별시, 도, 시, 군, 구, 지역, 지방, 주 등)를 교차 검증합니다.

## 검증 테스트 케이스

규칙을 수정한 뒤 반드시 아래 케이스로 검증합니다:
- **통과해야 하는 지명**: `제주도`, `경주`, `부산`, `강릉`, `여수`, `서울`, `교토`, `파리`, `로마`, `방콕`, `발리`
- **차단해야 하는 비지명**: `사과`, `컴퓨터`, `사랑`, `고양이`, `김치찌개`, `아메리카노`, `12345`, `asdfgh`, `스타벅스`
