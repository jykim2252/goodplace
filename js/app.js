/**
 * jangkimPlace 메인 애플리케이션 컨트롤러 (app.js)
 * - 사용자 입력 처리, 지명 검증 → 실시간 웹 검색 → 여행 블로그 작성 및 추가 추천지 5곳 탐색을 조율한다.
 */
window.jangkimPlace = window.jangkimPlace || {};

(function () {
  const { Config, Validator, SearchService, BlogWriter, Renderer } = window.jangkimPlace;
  const RECENT_STORAGE_KEY = 'jangkimplace_recent_places_v1';

  let isSearching = false;
  let currentSession = null;
  let shownQuery = '';

  /** 최근 검색한 지명 목록 로드 */
  function loadRecentPlaces() {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
    } catch (_err) {
      return [];
    }
  }

  /** 최근 검색한 지명 저장 */
  function saveRecentPlace(placeName) {
    try {
      const current = loadRecentPlaces().filter((p) => p !== placeName);
      const next = [placeName, ...current].slice(0, 5);
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      renderRecentChips();
    } catch (_err) {
      // 스토리지 비활성 환경 무시
    }
  }

  /** 인기 여행지 칩 렌더링 */
  function renderPopularChips() {
    const host = document.getElementById('popular-chips');
    if (!host) return;
    host.innerHTML = `<span class="chip-label">인기 여행지</span>`;
    Config.POPULAR_PLACES.forEach((placeName) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'place-chip';
      btn.textContent = placeName;
      btn.addEventListener('click', () => triggerSearch(placeName));
      host.appendChild(btn);
    });
  }

  /** 최근 검색 지명 칩 렌더링 */
  function renderRecentChips() {
    const host = document.getElementById('recent-chips');
    if (!host) return;
    const recent = loadRecentPlaces();
    if (recent.length === 0) {
      host.classList.add('hidden');
      return;
    }
    host.classList.remove('hidden');
    host.innerHTML = `<span class="chip-label">최근 본 여행지</span>`;
    recent.forEach((placeName) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'place-chip recent';
      btn.textContent = placeName;
      btn.addEventListener('click', () => triggerSearch(placeName));
      host.appendChild(btn);
    });
  }

  /** 검색 버튼 및 추가 추천지 버튼 활성화/비활성화 */
  function setSearchBusy(busy) {
    isSearching = busy;
    const input = document.getElementById('place-input');
    const submitBtn = document.getElementById('search-submit');
    const headerMoreBtn = document.getElementById('header-more-btn');
    const footerMoreBtn = document.getElementById('more-spots-btn');
    if (input) input.disabled = busy;
    if (submitBtn) {
      submitBtn.disabled = busy;
      submitBtn.textContent = busy ? '블로그 생성 중...' : '여행 블로그 만들기';
    }
    if (headerMoreBtn) headerMoreBtn.disabled = busy;
    if (footerMoreBtn) footerMoreBtn.disabled = busy;
  }

  /** 랜딩 초기화 및 재검색 포커스 */
  function focusNewSearch() {
    if (isSearching) return;
    currentSession = null;
    shownQuery = '';
    syncUrl('');
    const landingHero = document.getElementById('landing-hero');
    const blogSec = document.getElementById('blog-section');
    const tabNav = document.getElementById('blog-tab-nav');
    const input = document.getElementById('place-input');

    if (landingHero) landingHero.classList.remove('compact');
    if (blogSec) blogSec.classList.add('hidden');
    if (tabNav) tabNav.classList.add('hidden');
    Renderer.hideValidationError();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (input) {
      input.value = '';
      setTimeout(() => input.focus(), 250);
    }
  }

  /** 주소창의 ?q= 값 (공유 링크) */
  function readQueryFromUrl() {
    return (new URLSearchParams(window.location.search).get('q') || '').trim();
  }

  /** 현재 여행지를 주소에 반영해 링크로 공유할 수 있게 한다 */
  function syncUrl(query) {
    if (readQueryFromUrl() === query) return;
    const url = new URL(window.location.href);
    url.hash = '';
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    try {
      window.history.pushState(null, '', url);
    } catch (_err) {
      // file:// 등 주소 변경이 막힌 환경 무시
    }
  }

  /** 핵심 실행 흐름: 지명 검증 → 웹 검색 → 블로그 작성 → 화면 출력 */
  async function triggerSearch(rawQuery) {
    if (isSearching) return;

    const input = document.getElementById('place-input');
    const query = (rawQuery ?? input?.value ?? '').trim();
    if (input) input.value = query;

    Renderer.hideValidationError();
    setSearchBusy(true);

    try {
      // 1단계: 지명 유효성 검증
      Renderer.showLoading(query || '여행지', 1, `'${query || '입력값'}'이(가) 실제 지명인지 확인하고 있습니다...`);
      const validation = await Validator.validatePlaceName(query);

      if (!validation.valid) {
        Renderer.hideLoading();
        Renderer.showValidationError(validation.reason);
        setSearchBusy(false);
        return;
      }

      const validPlace = validation.place;

      // 2~3단계: 실시간 웹 검색 (인기 명소 5곳 + 실사 사진)
      const searchResult = await SearchService.searchDestination(validPlace, (step, msg) => {
        Renderer.showLoading(validPlace.koName, step, msg);
      });

      currentSession = searchResult;

      // 4단계: 안내형 여행 블로그 글 작성
      Renderer.showLoading(
        validPlace.koName,
        4,
        `'${validPlace.koName}' 인기 명소 ${searchResult.spots.length}곳의 여행 블로그를 작성하고 있습니다...`
      );
      const blogPost = BlogWriter.composeBlogPost(searchResult);

      // 최근 검색 저장 & 화면 렌더링
      saveRecentPlace(validPlace.koName);
      shownQuery = query;
      syncUrl(query);
      Renderer.hideLoading();
      Renderer.renderBlogPost(blogPost, {
        onNewSearchClick: focusNewSearch,
        onMoreSpotsClick: triggerAdditionalSpots,
      });
      Renderer.updateReadingProgress();
    } catch (error) {
      Renderer.hideLoading();
      Renderer.showValidationError(
        error?.message || '웹 검색 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.'
      );
    } finally {
      setSearchBusy(false);
    }
  }

  /** 추가 추천지 버튼 클릭 시 기존 5곳 제외 또 다른 5곳 검색 및 블로그 렌더링 */
  async function triggerAdditionalSpots() {
    if (isSearching || !currentSession) return;

    const placeName = currentSession.place.koName;
    Renderer.hideValidationError();
    setSearchBusy(true);

    try {
      Renderer.showLoading(
        placeName,
        2,
        `'${placeName}'의 기존 5곳 외에 또 다른 추천 명소 5곳을 웹에서 찾고 있습니다...`
      );

      const nextResult = await SearchService.fetchAdditionalSpots(currentSession, (step, msg) => {
        Renderer.showLoading(placeName, step, msg);
      });

      if (!nextResult.hasMore) {
        Renderer.hideLoading();
        const blogSec = document.getElementById('blog-section');
        if (blogSec) blogSec.classList.remove('hidden');
        Renderer.showToast(`'${placeName}'에서 더 이상 새로운 추천 명소를 찾기 어렵습니다. 다른 지명을 검색해 보세요.`);
        return;
      }

      currentSession = nextResult;

      Renderer.showLoading(
        placeName,
        4,
        `'${placeName}' 추가 추천지 ${nextResult.round}탄(${nextResult.spots.length}곳) 블로그를 작성하고 있습니다...`
      );
      const nextBlogPost = BlogWriter.composeBlogPost(nextResult);

      Renderer.hideLoading();
      Renderer.renderBlogPost(nextBlogPost, {
        onNewSearchClick: focusNewSearch,
        onMoreSpotsClick: triggerAdditionalSpots,
      });
      Renderer.updateReadingProgress();
      Renderer.showToast(`'${placeName}' 추가 추천 명소 ${nextResult.spots.length}곳을 불러왔습니다.`);
    } catch (error) {
      Renderer.hideLoading();
      const blogSec = document.getElementById('blog-section');
      if (blogSec) blogSec.classList.remove('hidden');
      Renderer.showToast(error?.message || '추가 추천지를 불러오는 중 오류가 발생했습니다.');
    } finally {
      setSearchBusy(false);
    }
  }

  /** 초기 이벤트 바인딩 */
  function init() {
    renderPopularChips();
    renderRecentChips();

    const form = document.getElementById('search-form');
    const input = document.getElementById('place-input');
    const headerCopyBtn = document.getElementById('header-copy-btn');
    const headerPrintBtn = document.getElementById('header-print-btn');
    const headerMoreBtn = document.getElementById('header-more-btn');
    const resetBtn = document.getElementById('header-reset-btn');
    const brandHome = document.getElementById('brand-home');
    const lightbox = document.getElementById('lightbox');
    const lightboxClose = document.getElementById('lightbox-close');

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        triggerSearch(input?.value || '');
      });
    }

    if (input) {
      input.addEventListener('input', () => {
        Renderer.hideValidationError();
      });
    }

    if (headerCopyBtn) {
      headerCopyBtn.addEventListener('click', Renderer.copyCurrentBlogPost);
    }

    if (headerPrintBtn) {
      headerPrintBtn.addEventListener('click', () => window.print());
    }

    if (headerMoreBtn) {
      headerMoreBtn.addEventListener('click', triggerAdditionalSpots);
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', focusNewSearch);
    }

    if (brandHome) {
      brandHome.addEventListener('click', (e) => {
        e.preventDefault();
        focusNewSearch();
      });
    }

    if (lightboxClose) {
      lightboxClose.addEventListener('click', Renderer.closeLightbox);
    }

    if (lightbox) {
      lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) Renderer.closeLightbox();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (!Renderer.isLightboxOpen()) return;
      if (e.key === 'Escape') Renderer.closeLightbox();
      // 라이트박스 안에서 포커스를 받을 요소는 닫기 버튼뿐이므로 밖으로 나가지 않게 한다
      if (e.key === 'Tab') {
        e.preventDefault();
        lightboxClose?.focus();
      }
    });

    // 뒤로/앞으로 가기 (목차 #앵커 이동은 여행지가 그대로이므로 제외)
    window.addEventListener('popstate', () => {
      const query = readQueryFromUrl();
      if (query === shownQuery) return;
      if (query) triggerSearch(query);
      else focusNewSearch();
    });

    window.addEventListener('scroll', Renderer.updateReadingProgress, { passive: true });

    // 공유 링크(?q=경주)로 들어오면 바로 검색
    const sharedQuery = readQueryFromUrl();
    if (sharedQuery) triggerSearch(sharedQuery);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
