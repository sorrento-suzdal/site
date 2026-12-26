document.addEventListener('DOMContentLoaded', function () {
  initNavToggle();
  initSliders();
  initCarousel();
  initScrollAnimations();
  hydrateFromContentJson();
});

const TELEGRAM_ICON_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">' +
  '<path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.193l-1.87 8.81c-.138.625-.49.778-.99.485l-2.73-2.01-1.318 1.268c-.15.15-.275.275-.564.275l.198-2.79 5.045-4.556c.22-.196-.048-.304-.342-.108l-6.237 3.93-2.69-.84c-.585-.183-.6-.585.122-.88l10.47-4.04c.487-.18.912.112.752.88z"/>' +
  '</svg>';

const WHATSAPP_ICON_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">' +
  '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>' +
  '</svg>';

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getByPath(obj, path) {
  if (!obj || !path) return undefined;
  return path.split('.').reduce(function (acc, key) {
    return acc && Object.prototype.hasOwnProperty.call(acc, key) ? acc[key] : undefined;
  }, obj);
}

/**
 * Loads content.json and hydrates theme variables, shared chrome, and page lists.
 * Falls back silently to the existing static HTML if fetch fails (e.g., file://).
 */
async function hydrateFromContentJson() {
  let data;
  try {
    const res = await fetch('content.json', { cache: 'no-store' });
    if (!res.ok) return;
    data = await res.json();
  } catch (err) {
    return;
  }

  // Apply theme CSS custom properties
  if (data.theme && typeof data.theme === 'object') {
    const rootStyle = document.documentElement.style;
    Object.keys(data.theme).forEach(function (prop) {
      if (prop.startsWith('--') && typeof data.theme[prop] === 'string') {
        rootStyle.setProperty(prop, data.theme[prop]);
      }
    });
  }

  // Hydrate simple text hooks
  document.querySelectorAll('[data-content]').forEach(function (el) {
    const val = getByPath(data, el.getAttribute('data-content'));
    if (typeof val === 'string') {
      el.textContent = val;
    }
  });

  // Hydrate simple image hooks
  document.querySelectorAll('[data-image]').forEach(function (el) {
    const key = el.getAttribute('data-image');
    const val = getByPath(data, key);
    if (typeof val === 'string' && val) {
      el.setAttribute('src', val);
      const altVal = getByPath(data, key + 'Alt');
      if (typeof altVal === 'string') {
        el.setAttribute('alt', altVal);
      }
    }
  });

  const page = document.body.getAttribute('data-page');
  const pages = data.pages || {};

  if (page === 'index' && pages.index) {
    hydrateIndexPage(pages.index);
  } else if (page === 'uslugi' && pages.uslugi) {
    hydrateUslugiPage(pages.uslugi);
  } else if (page === 'loshadi' && pages.loshadi) {
    hydrateLoshadiPage(pages.loshadi);
  } else if (page === 'preimuschestva' && pages.preimuschestva) {
    hydratePreimuschestvaPage(pages.preimuschestva);
  } else if (page === 'galereya' && pages.galereya) {
    hydrateGalereyaPage(pages.galereya);
  }
}

function hydrateIndexPage(indexData) {
  // Call button href
  const callBtn = document.getElementById('hero-call-btn');
  if (callBtn && indexData.callPhone) {
    callBtn.setAttribute('href', 'tel:' + indexData.callPhone);
  }

  // Hero slides
  const heroSlider = document.getElementById('hero-slider');
  if (heroSlider && Array.isArray(indexData.heroSlides) && indexData.heroSlides.length) {
    const track = heroSlider.querySelector('.slider-track');
    if (track) {
      track.innerHTML = indexData.heroSlides
        .map(function (slide, idx) {
          const src = typeof slide === 'string' ? slide : slide.src;
          const alt = typeof slide === 'string' ? '' : (slide.alt || '');
          return (
            '<div class="slide' + (idx === 0 ? ' is-active' : '') + '">' +
            '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(alt) + '" />' +
            '</div>'
          );
        })
        .join('');
      delete heroSlider.dataset.sliderInited;
      setupSlider(heroSlider);
    }
  }

  // Section overview cards (desktop grid + mobile carousel)
  if (Array.isArray(indexData.sections) && indexData.sections.length) {
    const grid = document.getElementById('index-sections-grid');
    if (grid) {
      grid.innerHTML = indexData.sections
        .map(function (sec) {
          return (
            '<article class="card">' +
            '<h3>' + escapeHtml(sec.title) + '</h3>' +
            '<p class="card-text">' + escapeHtml(sec.text) + '</p>' +
            '<a href="' + escapeHtml(sec.link || '#') + '" class="btn btn-primary">' +
            escapeHtml(sec.buttonText || 'Открыть') +
            '</a>' +
            '</article>'
          );
        })
        .join('');
    }

    const carousel = document.getElementById('index-sections-carousel');
    if (carousel) {
      const track = carousel.querySelector('.carousel-track');
      const indicators = carousel.querySelector('.carousel-indicators');
      if (track) {
        track.innerHTML = indexData.sections
          .map(function (sec) {
            return (
              '<article class="card carousel-slide">' +
              '<h3>' + escapeHtml(sec.title) + '</h3>' +
              '<p class="card-text">' + escapeHtml(sec.text) + '</p>' +
              '<a href="' + escapeHtml(sec.link || '#') + '" class="btn btn-primary">' +
              escapeHtml(sec.buttonText || 'Открыть') +
              '</a>' +
              '</article>'
            );
          })
          .join('');
      }
      if (indicators) indicators.innerHTML = '';
      delete carousel.dataset.carouselInited;
      initCarousel();
    }
  }

  // Contacts people
  const contactsPeople = document.getElementById('contacts-people');
  if (contactsPeople && Array.isArray(indexData.contacts) && indexData.contacts.length) {
    contactsPeople.innerHTML = indexData.contacts
      .map(function (person) {
        const messengers = [];
        if (person.telegram) {
          messengers.push(
            '<a href="' + escapeHtml(person.telegram) + '" class="messenger-btn" target="_blank" rel="noopener noreferrer" aria-label="Telegram">' +
            TELEGRAM_ICON_SVG + '</a>'
          );
        }
        if (person.whatsapp) {
          messengers.push(
            '<a href="' + escapeHtml(person.whatsapp) + '" class="messenger-btn" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">' +
            WHATSAPP_ICON_SVG + '</a>'
          );
        }
        return (
          '<div>' +
          '<h3>' + escapeHtml(person.role) + '</h3>' +
          '<p class="contact-name">' + escapeHtml(person.name) + '</p>' +
          '<a href="tel:' + escapeHtml(person.phoneHref || person.phoneDisplay) + '" class="contact-phone">' +
          escapeHtml(person.phoneDisplay) +
          '</a>' +
          (messengers.length ? '<div class="messengers-buttons">' + messengers.join('') + '</div>' : '') +
          '</div>'
        );
      })
      .join('');
  }

  initScrollAnimations();
}

function buildMediaBlock(photos, fallbackAlt) {
  const list = Array.isArray(photos)
    ? photos.map(function (p) {
        return typeof p === 'string' ? { src: p, alt: fallbackAlt || '' } : { src: p.src, alt: p.alt || fallbackAlt || '' };
      })
    : [];

  if (list.length === 0) {
    return '<div class="split-media"></div>';
  }
  if (list.length === 1) {
    return (
      '<div class="split-media">' +
      '<img src="' + escapeHtml(list[0].src) + '" alt="' + escapeHtml(list[0].alt) + '" loading="lazy" />' +
      '</div>'
    );
  }

  const collageCount = Math.min(list.length, 4);
  const slotClasses = ['a', 'b', 'c', 'd'];
  const collageItems = list
    .slice(0, collageCount)
    .map(function (p, i) {
      return (
        '<img class="collage-item collage-item--' + slotClasses[i] + '" ' +
        'src="' + escapeHtml(p.src) + '" alt="' + escapeHtml(p.alt) + '" loading="lazy" />'
      );
    })
    .join('');

  const slides = list
    .map(function (p, i) {
      return (
        '<div class="slide' + (i === 0 ? ' is-active' : '') + '">' +
        '<img src="' + escapeHtml(p.src) + '" alt="' + escapeHtml(p.alt) + '" loading="lazy" />' +
        '</div>'
      );
    })
    .join('');

  return (
    '<div class="split-media">' +
    '<div class="collage collage--' + collageCount + '">' + collageItems + '</div>' +
    '<div class="mobile-slider slider" data-slider>' +
    '<div class="slider-track">' + slides + '</div>' +
    '<button class="slider-arrow slider-arrow--prev" type="button" aria-label="Предыдущее фото">&#10094;</button>' +
    '<button class="slider-arrow slider-arrow--next" type="button" aria-label="Следующее фото">&#10095;</button>' +
    '</div>' +
    '</div>'
  );
}

function hydrateUslugiPage(uslugiData) {
  const container = document.getElementById('uslugi-list');
  if (!container || !Array.isArray(uslugiData.items)) return;

  container.innerHTML = uslugiData.items
    .map(function (item, idx) {
      const reverseClass = idx % 2 === 1 ? ' split-section--reverse' : '';
      const metaRows = Array.isArray(item.meta) && item.meta.length
        ? '<dl class="meta-list">' +
          item.meta
            .map(function (m) {
              return '<div><dt>' + escapeHtml(m.label) + '</dt><dd>' + escapeHtml(m.value) + '</dd></div>';
            })
            .join('') +
          '</dl>'
        : '';

      return (
        '<article class="split-section' + reverseClass + '">' +
        buildMediaBlock(item.photos, item.title) +
        '<div class="split-content">' +
        '<h2>' + escapeHtml(item.title) + '</h2>' +
        '<p>' + escapeHtml(item.description) + '</p>' +
        metaRows +
        '</div>' +
        '</article>'
      );
    })
    .join('');

  initSliders();
  initScrollAnimations();
}

function hydrateLoshadiPage(loshadiData) {
  const container = document.getElementById('loshadi-list');
  if (!container || !Array.isArray(loshadiData.items)) return;

  container.innerHTML = loshadiData.items
    .map(function (item, idx) {
      const reverseClass = idx % 2 === 1 ? ' split-section--reverse' : '';
      return (
        '<article class="split-section' + reverseClass + '">' +
        buildMediaBlock(item.photos, item.name) +
        '<div class="split-content">' +
        '<h2>' + escapeHtml(item.name) + '</h2>' +
        (item.meta ? '<p class="horse-meta">' + escapeHtml(item.meta) + '</p>' : '') +
        '<p>' + escapeHtml(item.description) + '</p>' +
        '</div>' +
        '</article>'
      );
    })
    .join('');

  initSliders();
  initScrollAnimations();
}

function hydratePreimuschestvaPage(advData) {
  const container = document.getElementById('preimuschestva-list');
  if (!container || !Array.isArray(advData.items)) return;

  container.innerHTML = advData.items
    .map(function (item, idx) {
      const reverseClass = idx % 2 === 1 ? ' split-section--reverse' : '';
      const imgSrc = item.image || '';
      const imgAlt = item.alt || item.title || '';
      return (
        '<article class="split-section' + reverseClass + '">' +
        '<div class="split-media">' +
        (imgSrc ? '<img src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(imgAlt) + '" loading="lazy" />' : '') +
        '</div>' +
        '<div class="split-content">' +
        '<h2>' + escapeHtml(item.title) + '</h2>' +
        '<p>' + escapeHtml(item.description) + '</p>' +
        '</div>' +
        '</article>'
      );
    })
    .join('');

  initScrollAnimations();
}

function hydrateGalereyaPage(galData) {
  if (Array.isArray(galData.photos) && typeof window.renderGalleryPhotos === 'function') {
    window.renderGalleryPhotos(galData.photos);
  }
}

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

  if (prevBtn) prevBtn.style.display = '';
  if (nextBtn) nextBtn.style.display = '';

  function goTo(index) {
    const normalized = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === normalized);
    });
    currentIndex = normalized;
  }

  function step(delta) {
    goTo(currentIndex + delta);
  }

  function attachArrow(btn, delta) {
    if (!btn) return;
    btn.onclick = null;
    if (btn._sliderHandler) {
      btn.removeEventListener('pointerup', btn._sliderHandler);
    }
    btn._sliderHandler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      step(delta);
    };
    btn.addEventListener('pointerup', btn._sliderHandler, { passive: false });
  }

  attachArrow(prevBtn, -1);
  attachArrow(nextBtn, 1);
  goTo(currentIndex);
}

/**
 * Инициализация карусели со стрелочками для мобильных устройств
 */
function initCarousel() {
  const carousel = document.querySelector('[data-carousel]');
  if (!carousel) return;

  if (carousel.dataset.carouselInited === 'true') return;
  carousel.dataset.carouselInited = 'true';

  const track = carousel.querySelector('.carousel-track');
  const slides = Array.from(carousel.querySelectorAll('.carousel-slide'));
  const indicatorsContainer = carousel.querySelector('.carousel-indicators');
  const prevBtn = carousel.querySelector('.carousel-arrow--prev');
  const nextBtn = carousel.querySelector('.carousel-arrow--next');

  if (!track || !slides.length) return;

  let currentIndex = 0;

  if (slides.length === 1) {
    if (prevBtn) prevBtn.style.display = 'none';
    if (nextBtn) nextBtn.style.display = 'none';
    return;
  }

  if (prevBtn) prevBtn.style.display = '';
  if (nextBtn) nextBtn.style.display = '';

  slides.forEach((_, index) => {
    const indicator = document.createElement('button');
    indicator.classList.add('carousel-indicator');
    indicator.setAttribute('aria-label', `Перейти к слайду ${index + 1}`);
    if (index === 0) indicator.classList.add('is-active');
    indicator.addEventListener('click', () => goToSlide(index));
    indicatorsContainer.appendChild(indicator);
  });

  const indicators = Array.from(indicatorsContainer.querySelectorAll('.carousel-indicator'));

  function goToSlide(index) {
    const normalized = (index + slides.length) % slides.length;
    currentIndex = normalized;
    if (slides.length > 0 && slides[0].offsetWidth > 0) {
      const slideWidth = slides[0].offsetWidth;
      const gap = 20;
      const translateX = currentIndex * (slideWidth + gap);
      track.style.transform = `translateX(-${translateX}px)`;
    } else {
      track.style.transform = `translateX(-${currentIndex * 100}%)`;
    }
    indicators.forEach((indicator, i) => {
      indicator.classList.toggle('is-active', i === normalized);
    });
  }

  function step(delta) {
    goToSlide(currentIndex + delta);
  }

  function attachArrow(btn, delta) {
    if (!btn) return;
    btn.onclick = null;
    if (btn._sliderHandler) {
      btn.removeEventListener('pointerup', btn._sliderHandler);
    }
    btn._sliderHandler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      step(delta);
    };
    btn.addEventListener('pointerup', btn._sliderHandler, { passive: false });
  }

  attachArrow(prevBtn, -1);
  attachArrow(nextBtn, 1);
  goToSlide(currentIndex);
}

/**
 * Инициализация анимаций при скролле
 */
function initScrollAnimations() {
  const observerOptions = {
    threshold: 0.05,
    rootMargin: '0px 0px -100px 0px'
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('animated');
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);

  function isElementInViewport(el) {
    const rect = el.getBoundingClientRect();
    return (
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.right <= (window.innerWidth || document.documentElement.clientWidth)
    );
  }

  const cards = document.querySelectorAll('.card, .horse-card, .advantage-card');
  cards.forEach((card, index) => {
    if (!card.classList.contains('animate-on-scroll')) {
      card.classList.add('animate-on-scroll', 'animate-slide-up');
      if (index % 3 === 1) {
        card.classList.add('animate-delay-1');
      } else if (index % 3 === 2) {
        card.classList.add('animate-delay-2');
      }
      observer.observe(card);
    }
  });

  const sectionHeaders = document.querySelectorAll('.section-header');
  sectionHeaders.forEach(header => {
    const contactsSection = header.closest('#contacts');
    if (contactsSection) return;
    if (!header.classList.contains('animate-on-scroll')) {
      header.classList.add('animate-on-scroll', 'animate-slide-up');
      observer.observe(header);
    }
  });

  const contactBlocks = document.querySelectorAll('.contacts-block');
  contactBlocks.forEach((block, index) => {
    const contactsSection = block.closest('#contacts');
    if (contactsSection) return;
    if (!block.classList.contains('animate-on-scroll')) {
      block.classList.add('animate-on-scroll', 'animate-fade-in');
      if (index > 0) {
        block.classList.add(`animate-delay-${Math.min(index, 4)}`);
      }
      observer.observe(block);
    }
  });

  const splitSections = document.querySelectorAll('.split-section');
  splitSections.forEach((section, index) => {
    section.classList.add('animate-on-scroll');
    if (index > 0) {
      section.style.transitionDelay = `${Math.min(index * 0.1, 0.4)}s`;
    }
    observer.observe(section);

    setTimeout(() => {
      if (isElementInViewport(section) && !section.classList.contains('animated')) {
        section.classList.add('animated');
        observer.unobserve(section);
      }
    }, 200);
  });

  const existingAnimatedElements = document.querySelectorAll('.animate-on-scroll');
  existingAnimatedElements.forEach(el => {
    if (!el.classList.contains('animated')) {
      observer.observe(el);
    }
  });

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
      window.removeEventListener('scroll', handleScroll);
    }
  };
  window.addEventListener('scroll', handleScroll, { passive: true });
}
