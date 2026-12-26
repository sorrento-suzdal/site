document.addEventListener('DOMContentLoaded', function () {
  initNavToggle();
  initSliders();
  initCarousel();
  initScrollAnimations();
});

function initNavToggle() {
  const nav = document.querySelector('.main-nav');
  const toggle = document.querySelector('.nav-toggle');
  if (!nav || !toggle) return;

  toggle.addEventListener('click', () => {
    nav.classList.toggle('is-open');
  });

  nav.addEventListener('click', (e) => {
    if (e.target.tagName === 'A') {
      nav.classList.remove('is-open');
    }
  });
}

function initSliders() {
  const sliders = document.querySelectorAll('[data-slider]');
  if (!sliders.length) return;

  sliders.forEach(setupSlider);
}

/**
 * Настройка одного слайдера
 * Логика переписана заново, с защитой от повторной инициализации
 * и максимально простым управлением индексом.
 */
function setupSlider(root) {
  // Не даём инициализировать один и тот же слайдер дважды
  if (root.dataset.sliderInited === 'true') return;
  root.dataset.sliderInited = 'true';

  const track = root.querySelector('.slider-track');
  const slides = track ? Array.from(track.querySelectorAll('.slide')) : [];
  if (!slides.length) return;

  const prevBtn = root.querySelector('.slider-arrow--prev');
  const nextBtn = root.querySelector('.slider-arrow--next');

  // Находим текущий активный слайд или берём первый
  let currentIndex = slides.findIndex((s) => s.classList.contains('is-active'));
  if (currentIndex < 0) currentIndex = 0;

  // Если только один слайд — показываем его и убираем стрелки
  if (slides.length === 1) {
    if (prevBtn) prevBtn.style.display = 'none';
    if (nextBtn) nextBtn.style.display = 'none';
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === currentIndex);
    });
    return;
  }

  /**
   * Вспомогательная функция: активируем слайд по индексу
   */
  function goTo(index) {
    const normalized = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === normalized);
    });
    currentIndex = normalized;
  }

  /**
   * Сдвиг на +1 / -1 слайда
   */
  function step(delta) {
    goTo(currentIndex + delta);
  }

  /**
   * Один обработчик для мыши и тачей (pointer события),
   * чтобы избежать ситуации, когда touch + click срабатывают дважды.
   */
  function attachArrow(btn, delta) {
    if (!btn) return;

    // Убираем стандартный click, если он вдруг где-то прописан в разметке
    btn.onclick = null;

    btn.addEventListener(
      'pointerup',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        step(delta);
      },
      { passive: false }
    );
  }

  attachArrow(prevBtn, -1);
  attachArrow(nextBtn, 1);

  // На всякий случай один раз синхронизируем состояние слайдов с currentIndex
  goTo(currentIndex);
}

/**
 * Инициализация карусели со стрелочками для мобильных устройств
 */
function initCarousel() {
  const carousel = document.querySelector('[data-carousel]');
  if (!carousel) return;

  // Не даём инициализировать карусель дважды
  if (carousel.dataset.carouselInited === 'true') return;
  carousel.dataset.carouselInited = 'true';

  const track = carousel.querySelector('.carousel-track');
  const slides = Array.from(carousel.querySelectorAll('.carousel-slide'));
  const indicatorsContainer = carousel.querySelector('.carousel-indicators');
  const prevBtn = carousel.querySelector('.carousel-arrow--prev');
  const nextBtn = carousel.querySelector('.carousel-arrow--next');

  if (!track || !slides.length) return;

  // Находим текущий активный слайд или берём первый
  let currentIndex = 0;

  // Если только один слайд — убираем стрелки
  if (slides.length === 1) {
    if (prevBtn) prevBtn.style.display = 'none';
    if (nextBtn) nextBtn.style.display = 'none';
    return;
  }

  // Создаем индикаторы
  slides.forEach((_, index) => {
    const indicator = document.createElement('button');
    indicator.classList.add('carousel-indicator');
    indicator.setAttribute('aria-label', `Перейти к слайду ${index + 1}`);
    if (index === 0) indicator.classList.add('is-active');
    indicator.addEventListener('click', () => goToSlide(index));
    indicatorsContainer.appendChild(indicator);
  });

  const indicators = Array.from(indicatorsContainer.querySelectorAll('.carousel-indicator'));

  /**
   * Вспомогательная функция: активируем слайд по индексу
   */
  function goToSlide(index) {
    const normalized = (index + slides.length) % slides.length;
    currentIndex = normalized;
    // Рассчитываем сдвиг с учетом ширины слайда и отступа справа
    if (slides.length > 0 && slides[0].offsetWidth > 0) {
      const slideWidth = slides[0].offsetWidth;
      const gap = 20; // соответствует margin-right в CSS
      const translateX = currentIndex * (slideWidth + gap);
      track.style.transform = `translateX(-${translateX}px)`;
    } else {
      // Fallback на процентный расчет, если offsetWidth еще не доступен
      track.style.transform = `translateX(-${currentIndex * 100}%)`;
    }
    indicators.forEach((indicator, i) => {
      indicator.classList.toggle('is-active', i === normalized);
    });
  }

  /**
   * Сдвиг на +1 / -1 слайда
   */
  function step(delta) {
    goToSlide(currentIndex + delta);
  }

  /**
   * Один обработчик для мыши и тачей (pointer события),
   * чтобы избежать ситуации, когда touch + click срабатывают дважды.
   */
  function attachArrow(btn, delta) {
    if (!btn) return;

    // Убираем стандартный click, если он вдруг где-то прописан в разметке
    btn.onclick = null;

    btn.addEventListener(
      'pointerup',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        step(delta);
      },
      { passive: false }
    );
  }

  attachArrow(prevBtn, -1);
  attachArrow(nextBtn, 1);

  // На всякий случай один раз синхронизируем состояние слайдов с currentIndex
  goToSlide(currentIndex);
}

/**
 * Инициализация анимаций при скролле
 */
function initScrollAnimations() {
  // Intersection Observer для отслеживания видимости элементов
  const observerOptions = {
    threshold: 0.05,
    rootMargin: '0px 0px -100px 0px'
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('animated');
        // Отключаем наблюдение после анимации для оптимизации
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);

  // Вспомогательная функция для проверки видимости элемента
  function isElementInViewport(el) {
    const rect = el.getBoundingClientRect();
    return (
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.right <= (window.innerWidth || document.documentElement.clientWidth)
    );
  }

  // Анимация для карточек в сетке с задержкой
  const cards = document.querySelectorAll('.card, .horse-card, .advantage-card');
  cards.forEach((card, index) => {
    if (!card.classList.contains('animate-on-scroll')) {
      card.classList.add('animate-on-scroll', 'animate-slide-up');
      // Добавляем задержку для последовательного появления
      if (index % 3 === 1) {
        card.classList.add('animate-delay-1');
      } else if (index % 3 === 2) {
        card.classList.add('animate-delay-2');
      }
      observer.observe(card);
    }
  });

  // Анимация для заголовков секций (исключаем секцию контактов)
  const sectionHeaders = document.querySelectorAll('.section-header');
  sectionHeaders.forEach(header => {
    // Пропускаем заголовок секции контактов на главной странице
    const contactsSection = header.closest('#contacts');
    if (contactsSection) {
      return; // Не добавляем анимацию для секции контактов
    }
    if (!header.classList.contains('animate-on-scroll')) {
      header.classList.add('animate-on-scroll', 'animate-slide-up');
      observer.observe(header);
    }
  });

  // Анимация для контактных блоков (исключаем секцию контактов на главной)
  const contactBlocks = document.querySelectorAll('.contacts-block');
  contactBlocks.forEach((block, index) => {
    // Пропускаем блоки в секции контактов на главной странице
    const contactsSection = block.closest('#contacts');
    if (contactsSection) {
      return; // Не добавляем анимацию для секции контактов
    }
    if (!block.classList.contains('animate-on-scroll')) {
      block.classList.add('animate-on-scroll', 'animate-fade-in');
      if (index > 0) {
        block.classList.add(`animate-delay-${Math.min(index, 4)}`);
      }
      observer.observe(block);
    }
  });

  // Анимация для split-section - они уже имеют начальное состояние в CSS
  const splitSections = document.querySelectorAll('.split-section');
  splitSections.forEach((section, index) => {
    // Добавляем класс для отслеживания
    section.classList.add('animate-on-scroll');
    if (index > 0) {
      section.style.transitionDelay = `${Math.min(index * 0.1, 0.4)}s`;
    }
    // Всегда используем observer для единообразия
    observer.observe(section);
    
    // Дополнительная проверка: если элемент уже виден, добавляем класс с небольшой задержкой
    setTimeout(() => {
      if (isElementInViewport(section) && !section.classList.contains('animated')) {
        section.classList.add('animated');
        observer.unobserve(section);
      }
    }, 200);
  });

  // Наблюдаем за всеми элементами с классом animate-on-scroll, которые уже были в разметке
  const existingAnimatedElements = document.querySelectorAll('.animate-on-scroll');
  existingAnimatedElements.forEach(el => {
    if (!el.classList.contains('animated')) {
      observer.observe(el);
    }
  });

  // Fallback: при первом скролле проверяем все элементы еще раз
  let hasScrolled = false;
  const handleScroll = () => {
    if (!hasScrolled) {
      hasScrolled = true;
      const allAnimated = document.querySelectorAll('.animate-on-scroll:not(.animated)');
      allAnimated.forEach(el => {
        const rect = el.getBoundingClientRect();
        const isVisible = rect.top < window.innerHeight + 100 && rect.bottom > -100;
        if (isVisible) {
          el.classList.add('animated');
          observer.unobserve(el);
        }
      });
      // Удаляем обработчик после первого скролла
      window.removeEventListener('scroll', handleScroll);
    }
  };
  window.addEventListener('scroll', handleScroll, { passive: true });
}
