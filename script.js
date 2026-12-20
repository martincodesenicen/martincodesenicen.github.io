console.log("Portfolio engine active.");

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const statusRegion = document.querySelector(".status-region");

// Notificación discreta para confirmar acciones o errores reales de carga
function announceStatus(message, type = "is-success") {
    if (!statusRegion) return;

    const note = document.createElement("div");
    note.className = `status-message ${type}`;
    note.setAttribute("role", type === "is-error" ? "alert" : "status");
    note.textContent = message;
    statusRegion.appendChild(note);

    window.setTimeout(() => {
        note.remove();
    }, 4000);
}

// Estado de carga y recuperación ante error para cualquier imagen
function buildErrorOverlay(message, onRetry) {
    const overlay = document.createElement("div");
    overlay.className = "error-state";

    const text = document.createElement("p");
    text.textContent = message;

    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "btn-retry";
    retryBtn.textContent = "Reintentar";
    retryBtn.addEventListener("click", () => onRetry(retryBtn));

    overlay.appendChild(text);
    overlay.appendChild(retryBtn);
    return overlay;
}

function buildEmptyOverlay(message) {
    const overlay = document.createElement("div");
    overlay.className = "empty-state";

    const text = document.createElement("p");
    text.textContent = message;
    overlay.appendChild(text);
    return overlay;
}

function reloadImageElement(img, retryBtn, onDone) {
    const originalSrc = img.dataset.originalSrc || img.getAttribute("src");
    if (!originalSrc) return;

    img.dataset.originalSrc = originalSrc;
    img.dataset.loadState = "loading";
    img.classList.remove("is-ready");
    retryBtn.disabled = true;
    retryBtn.textContent = "Cargando...";

    const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";
    const separator = originalSrc.includes("?") ? "&" : "?";
    const nextSrc = isHttp ? `${originalSrc}${separator}retry=${Date.now()}` : originalSrc;

    const handleRetryLoad = () => {
        img.removeEventListener("load", handleRetryLoad);
        img.removeEventListener("error", handleRetryError);
        img.dataset.loadState = "loaded";
        img.classList.add("is-ready");
        onDone(true);
        announceStatus("Imagen cargada correctamente.", "is-success");
    };

    const handleRetryError = () => {
        img.removeEventListener("load", handleRetryLoad);
        img.removeEventListener("error", handleRetryError);
        img.dataset.loadState = "error";
        retryBtn.disabled = false;
        retryBtn.textContent = "Reintentar";
        onDone(false);
    };

    img.addEventListener("load", handleRetryLoad);
    img.addEventListener("error", handleRetryError);
    img.src = nextSrc;
}

function wireSingleMediaFrame(frame) {
    const img = frame.querySelector("img");
    if (!img) return;

    let errorOverlay = null;

    function syncState(state) {
        frame.dataset.mediaState = state;
        if (state === "error") {
            if (!errorOverlay) {
                errorOverlay = buildErrorOverlay(
                    "No se pudo cargar la foto de perfil.",
                    retryBtn => reloadImageElement(img, retryBtn, ok => syncState(ok ? "loaded" : "error"))
                );
                frame.appendChild(errorOverlay);
            }
        } else if (errorOverlay) {
            errorOverlay.remove();
            errorOverlay = null;
        }
    }

    if (img.complete) {
        if (img.naturalWidth > 0) {
            img.classList.add("is-ready");
            syncState("loaded");
        } else {
            syncState("error");
        }
        return;
    }

    syncState("loading");
    img.addEventListener("load", () => {
        img.classList.add("is-ready");
        syncState("loaded");
    });
    img.addEventListener("error", () => {
        syncState("error");
    });
}

const heroMediaFrame = document.querySelector(".hero-media");
if (heroMediaFrame) {
    wireSingleMediaFrame(heroMediaFrame);
}

// Inicialización de Sliders nativos para los proyectos
const sliders = document.querySelectorAll(".slider");

sliders.forEach(slider => {
    const images = Array.from(slider.querySelectorAll("img"));
    const next = slider.querySelector(".next");
    const prev = slider.querySelector(".prev");

    if (images.length === 0) {
        slider.dataset.mediaState = "empty";
        if (prev) prev.disabled = true;
        if (next) next.disabled = true;
        slider.appendChild(buildEmptyOverlay("No hay capturas disponibles para este proyecto."));
        return;
    }

    let current = 0;
    let interval = null;
    let errorOverlay = null;

    // Indicador numérico compacto de posición del carrusel
    const counter = document.createElement("span");
    counter.className = "slider-counter";
    counter.setAttribute("aria-live", "polite");
    slider.appendChild(counter);

    if (images.length === 1) {
        if (prev) prev.disabled = true;
        if (next) next.disabled = true;
    }

    function syncActiveMediaState() {
        const activeImg = images[current];
        const state = activeImg.dataset.loadState || "loading";
        slider.dataset.mediaState = state;

        if (state === "error") {
            if (!errorOverlay) {
                errorOverlay = buildErrorOverlay(
                    "No se pudo cargar esta captura.",
                    retryBtn => reloadImageElement(activeImg, retryBtn, ok => {
                        activeImg.dataset.loadState = ok ? "loaded" : "error";
                        if (images[current] === activeImg) {
                            syncActiveMediaState();
                        }
                    })
                );
                slider.appendChild(errorOverlay);
            }
        } else if (errorOverlay) {
            errorOverlay.remove();
            errorOverlay = null;
        }
    }

    images.forEach((img, idx) => {
        if (img.complete) {
            if (img.naturalWidth > 0) {
                img.dataset.loadState = "loaded";
                img.classList.add("is-ready");
            } else {
                img.dataset.loadState = "error";
            }
        } else {
            img.dataset.loadState = "loading";
        }

        img.addEventListener("load", () => {
            img.dataset.loadState = "loaded";
            img.classList.add("is-ready");
            if (current === idx) syncActiveMediaState();
        });

        img.addEventListener("error", () => {
            img.dataset.loadState = "error";
            if (current === idx) syncActiveMediaState();
        });
    });

    function show(index) {
        images.forEach((img, idx) => {
            const isActive = idx === index;
            img.classList.toggle("active", isActive);
            img.setAttribute("aria-hidden", String(!isActive));
        });
        counter.textContent = `${index + 1} / ${images.length}`;
        syncActiveMediaState();
    }

    function nextSlide() {
        current = (current + 1) % images.length;
        show(current);
    }

    function prevSlide() {
        current = (current - 1 + images.length) % images.length;
        show(current);
    }

    function startAutoplay() {
        if (prefersReducedMotion || images.length <= 1) return;
        stopAutoplay();
        interval = window.setInterval(nextSlide, 5000);
    }

    function stopAutoplay() {
        if (interval !== null) {
            window.clearInterval(interval);
            interval = null;
        }
    }

    // Inicializar primer slide
    show(current);
    startAutoplay();

    if (next) {
        next.addEventListener("click", () => {
            nextSlide();
        });
    }

    if (prev) {
        prev.addEventListener("click", () => {
            prevSlide();
        });
    }

    // Pausar reproducción automática al interactuar con mouse o teclado
    slider.addEventListener("mouseenter", stopAutoplay);
    slider.addEventListener("mouseleave", startAutoplay);
    slider.addEventListener("focusin", stopAutoplay);
    slider.addEventListener("focusout", event => {
        if (!slider.contains(event.relatedTarget)) {
            startAutoplay();
        }
    });
});

// Resaltado accesible de la sección visible en la navegación
const navLinks = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
const trackedSections = navLinks
    .map(link => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

if ("IntersectionObserver" in window && trackedSections.length > 0) {
    const observer = new IntersectionObserver(
        entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const activeId = `#${entry.target.id}`;
                navLinks.forEach(link => {
                    if (link.getAttribute("href") === activeId) {
                        link.setAttribute("aria-current", "location");
                    } else {
                        link.removeAttribute("aria-current");
                    }
                });
            });
        },
        { rootMargin: "-30% 0px -60% 0px", threshold: 0 }
    );

    trackedSections.forEach(section => observer.observe(section));
}

// Renderizado de iconos vectoriales de Lucide
if (window.lucide && typeof window.lucide.createIcons === "function") {
    lucide.createIcons();
}
