// Main front-end JS for ExploreNaija (modernized)

// Enhanced image loader with fallback support
function setupImageFallbacks(imgElement, placeName) {
  const originalSrc = imgElement.src;

  // Add loading class for visual feedback
  imgElement.classList.add("image-loading");

  const onLoad = () => {
    imgElement.classList.remove("image-loading");
    imgElement.classList.add("image-loaded");
  };

  imgElement.addEventListener("load", onLoad);

  imgElement.addEventListener("error", () => {
    console.warn(`Image load failed for ${placeName}: ${originalSrc}`);
    imgElement.classList.remove("image-loading");
    imgElement.classList.add("image-error");

    // Try to load SVG fallback from local images
    const fallbackName = (placeName || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const fallbackSrc = `/images/${fallbackName}.svg`;

    if (originalSrc !== fallbackSrc) {
      imgElement.src = fallbackSrc;
    } else {
      // If SVG also fails, use a placeholder color
      imgElement.style.backgroundColor = "#E8F4F8";
      imgElement.style.display = "block";
    }
  });

  // Check if image is already loaded (cached)
  if (imgElement.complete && imgElement.naturalHeight !== 0) {
    onLoad();
  }
}

// Prefetch images from /api/images for grid cards (optional optimization)
async function prefetchGridImages(attractions) {
  if (attractions.length === 0) return;

  // Optionally prefetch images for better performance
  // This is non-blocking and improves perceived performance
  attractions.slice(0, 5).forEach(async (attraction) => {
    try {
      const query = encodeURIComponent(attraction.name + " Nigeria");
      const res = await fetch(`/api/images?place=${query}`);
      if (res.ok) {
        console.log(`✓ Prefetched images for ${attraction.name}`);
      }
    } catch (err) {
      // Silent fail - not critical
    }
  });
}

// Dynamically update grid card images from Unsplash API
// This function fetches high-quality images from Unsplash for each attraction
// and replaces the placeholder images in the grid while keeping text intact
async function updateGridImagesFromUnsplash(attractions) {
  if (attractions.length === 0) return;

  console.log("📸 Starting Unsplash image updates for attractions...");

  // Process each attraction in parallel for faster loading
  const promises = attractions.map(async (attraction) => {
    try {
      // Fetch images from our backend /api/images endpoint
      // This keeps the Unsplash API key secure on the server
      const query = encodeURIComponent(attraction.name + " Nigeria");
      const res = await fetch(`/api/images?place=${query}`);

      if (!res.ok) {
        console.warn(`✗ Failed to fetch images for ${attraction.name}`);
        return null;
      }

      const data = await res.json();

      if (data.images && data.images.length > 0) {
        // Use the first image from Unsplash results
        const firstImage = data.images[0];
        return {
          attractionId: attraction.id,
          attractionName: attraction.name,
          imageUrl: firstImage.url,
          thumbUrl: firstImage.thumb,
          unsplashUrl: firstImage.unsplashUrl,
          photographer: firstImage.photographer,
        };
      }
      return null;
    } catch (err) {
      console.error(
        `Error fetching images for ${attraction.name}:`,
        err.message,
      );
      return null;
    }
  });

  // Wait for all image fetches to complete
  const imageResults = await Promise.all(promises);

  // Filter out failed requests
  const successfulImages = imageResults.filter((result) => result !== null);

  if (successfulImages.length === 0) {
    console.log("⚠️ No Unsplash images found. Using fallback images.");
    // Show subtle notification to user
    const notification = document.createElement("div");
    notification.className = "notification-toast warning";
    notification.style.top = "20px"; // Override bottom default
    notification.style.bottom = "auto";
    notification.textContent =
      "⚠️ Could not load live images. Using cached versions.";
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 4000);
    return;
  }

  console.log(
    `✓ Successfully fetched ${successfulImages.length} Unsplash images`,
  );

  // Helper function to update cards in a specific grid
  function updateCardsInGrid(gridSelector) {
    const cards = document.querySelectorAll(`${gridSelector} .card`);
    cards.forEach((card) => {
      const imgElement = card.querySelector("img");
      if (!imgElement) return;

      // Try to match card by attraction name
      const cardHeading = card.querySelector("h4");
      if (!cardHeading) return;

      const cardName = cardHeading.textContent.trim();
      const imageData = successfulImages.find(
        (img) => img.attractionName === cardName,
      );

      if (!imageData) {
        // Add subtle "no image" indicator for cards without Unsplash data
        imgElement.style.opacity = "0.8";
        imgElement.title = "Using cached image (live images unavailable)";
        return;
      }

      // Store original source as data attribute for reference
      imgElement.dataset.originalSrc = imgElement.src;
      imgElement.dataset.fallbackSrc = imgElement.src;

      // Update to Unsplash image with high quality
      imgElement.src = imageData.thumbUrl;
      imgElement.alt = `${imageData.attractionName}`;

      // Add data attributes for potential future use (e.g., linking to Unsplash)
      imgElement.dataset.unsplashUrl = imageData.unsplashUrl;
      imgElement.dataset.photographer = imageData.photographer;

      // Reset loading state and setup new fallback
      imgElement.classList.remove("image-loaded", "image-error");
      setupImageFallbacks(imgElement, imageData.attractionName);

      console.log(`✓ Updated image for ${imageData.attractionName}`);
    });
  }

  // Update all grids (.attractions-grid, .more-grid, .search-results)
  updateCardsInGrid(".attractions-grid");
  updateCardsInGrid(".more-grid");
  updateCardsInGrid(".search-results");
}

async function fetchAttractions() {
  try {
    const res = await fetch("/api/attractions");
    if (!res.ok) throw new Error("Failed to load attractions");
    return res.json();
  } catch (err) {
    console.warn("Fetch failed, returning empty list —", err.message);
    return [];
  }
}

// Fetch images for a place from the backend /api/images endpoint
async function fetchImages(placeName) {
  try {
    const query = encodeURIComponent(placeName);
    const res = await fetch(`/api/images?place=${query}`);
    if (!res.ok) throw new Error(`Failed to fetch images: ${res.status}`);
    const data = await res.json();
    return data.images || [];
  } catch (err) {
    console.warn(`Failed to fetch images for "${placeName}":`, err.message);
    return [];
  }
}

// Display a modal or gallery with images for a place
function showImageGallery(placeName, images) {
  if (images.length === 0) {
    // Show friendly error modal instead of harsh alert
    const modal = document.createElement("div");
    modal.className = "image-gallery-modal";

    const content = document.createElement("div");
    content.className = "gallery-content";
    content.style.maxWidth = "400px";
    content.style.padding = "30px";
    content.style.textAlign = "center";
    content.style.height = "auto";

    const icon = document.createElement("div");
    icon.style.fontSize = "48px";
    icon.style.marginBottom = "16px";
    icon.textContent = "📷";

    const title = document.createElement("h3");
    title.className = "gallery-title";
    title.style.marginBottom = "12px";
    title.textContent = "Images Unavailable";

    const message = document.createElement("p");
    message.className = "muted";
    message.style.marginBottom = "20px";
    message.textContent = `We couldn't load live images for "${placeName}" right now. This might be due to API rate limits or connectivity issues. Please try again in a moment!`;

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Got it";
    closeBtn.className = "btn";
    closeBtn.addEventListener("click", () => modal.remove());

    content.appendChild(icon);
    content.appendChild(title);
    content.appendChild(message);
    content.appendChild(closeBtn);
    modal.appendChild(content);
    document.body.appendChild(modal);

    // Add close handlers
    setupModalCloseHandlers(modal);
    return;
  }

  // Create the main gallery modal
  const modal = document.createElement("div");
  modal.className = "image-gallery-modal";

  const content = document.createElement("div");
  content.className = "gallery-content";

  const header = document.createElement("div");
  header.className = "gallery-header";

  const close = document.createElement("button");
  close.className = "gallery-close";
  close.innerHTML = "✕";
  close.setAttribute("aria-label", "Close gallery");
  close.addEventListener("click", () => modal.remove());

  const title = document.createElement("h2");
  title.className = "gallery-title";
  title.textContent = placeName;

  header.appendChild(title);
  header.appendChild(close);

  const gallery = document.createElement("div");
  gallery.className = "gallery-grid";

  images.forEach((image) => {
    const imgContainer = document.createElement("div");
    imgContainer.className = "gallery-item";

    const img = document.createElement("img");
    img.className = "gallery-img image-loading";
    img.src = image.thumb;
    img.alt = image.alt;
    img.loading = "lazy";
    img.onload = () => img.classList.remove("image-loading");
    img.onerror = () => img.classList.remove("image-loading");
    img.addEventListener("click", () => {
      openLightbox(image.url, image.alt);
    });

    const info = document.createElement("div");
    info.className = "gallery-info";

    const photoBy = document.createElement("p");
    photoBy.className = "gallery-photographer";
    photoBy.innerHTML = `By <a href="${image.photographerUrl}" target="_blank">${escapeHtml(image.photographer)}</a>`;

    const altText = document.createElement("p");
    altText.className = "gallery-alt";
    altText.textContent = image.alt;

    info.appendChild(photoBy);
    info.appendChild(altText);

    imgContainer.appendChild(img);
    imgContainer.appendChild(info);
    gallery.appendChild(imgContainer);
  });

  content.appendChild(header);
  content.appendChild(gallery);
  modal.appendChild(content);
  document.body.appendChild(modal);

  setupModalCloseHandlers(modal);
}

// Helper to handle modal closing logic
function setupModalCloseHandlers(modal) {
  const handleEscape = (e) => {
    if (e.key === "Escape") {
      modal.remove();
      document.removeEventListener("keydown", handleEscape);
    }
  };

  document.addEventListener("keydown", handleEscape);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.remove();
      document.removeEventListener("keydown", handleEscape);
    }
  });
}

// Open full-size image in a lightbox
function openLightbox(url, alt) {
  const overlay = document.createElement("div");
  overlay.className = "lightbox-overlay";

  const img = document.createElement("img");
  img.src = url;
  img.alt = alt || "Full size image";
  img.className = "lightbox-img";

  overlay.appendChild(img);
  document.body.appendChild(overlay);

  // Close on click
  overlay.addEventListener("click", () => {
    overlay.remove();
  });

  // Close on Escape
  const handleEsc = (e) => {
    if (e.key === "Escape") {
      overlay.remove();
      document.removeEventListener("keydown", handleEsc);
    }
  };
  document.addEventListener("keydown", handleEsc);
}

// Click handler to fetch and display images for a place
async function handleImageClick(event, placeName) {
  event.preventDefault();
  const button = event.target;
  button.disabled = true;
  button.textContent = "⏳ Loading...";

  try {
    const images = await fetchImages(placeName);
    showImageGallery(placeName, images);
  } catch (err) {
    console.error("Error fetching images:", err);
    // Show friendly error notification
    const notification = document.createElement("div");
    notification.className = "notification-toast error";
    notification.textContent =
      "❌ Could not load images. Please try again later.";
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 4000);
  } finally {
    button.disabled = false;
    button.textContent = "View More Images";
  }
}

function renderStars(rating) {
  const full = Math.round(rating);
  return "★".repeat(full) + "☆".repeat(Math.max(0, 5 - full));
}

function escapeHtml(text) {
  if (!text) return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function createCard(item) {
  const card = document.createElement("article");
  card.className = "card";

  // Image element with enhanced fallback handling
  const img = document.createElement("img");
  const src = item.image || "";
  img.src = src;
  img.alt = escapeHtml(item.name || "");
  img.loading = "lazy";

  // Setup enhanced image fallback and loading states
  setupImageFallbacks(img, item.name);

  const content = document.createElement("div");
  content.className = "card-content";

  const h4 = document.createElement("h4");
  h4.innerHTML = `${escapeHtml(item.name)} <small style="color:var(--muted);font-weight:600">— ${escapeHtml(item.location)}</small>`;

  const p = document.createElement("p");
  p.textContent = item.description || "";

  const stars = document.createElement("div");
  stars.className = "stars";
  stars.setAttribute("aria-label", "Rating");
  stars.innerHTML = `${renderStars(item.rating)} <span style="font-weight:600;color:#0f172a">${(item.rating || 0).toFixed(1)}/5</span>`;

  // Add "View More Images" button
  const viewImagesBtn = document.createElement("button");
  viewImagesBtn.textContent = "View More Images";
  viewImagesBtn.className = "btn-view-more";
  viewImagesBtn.addEventListener("click", (e) =>
    handleImageClick(e, item.name),
  );

  content.appendChild(h4);
  content.appendChild(p);
  content.appendChild(stars);
  content.appendChild(viewImagesBtn);

  card.appendChild(img);
  card.appendChild(content);
  return card;
}

function renderGrid(container, list, limit) {
  container.innerHTML = "";
  const items = limit && list.length > limit ? list.slice(0, limit) : list;
  items.forEach((i) => container.appendChild(createCard(i)));
}

document.addEventListener("DOMContentLoaded", async () => {
  // IntersectionObserver to reveal elements when visible
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add("visible");
          observer.unobserve(en.target);
        }
      });
    },
    { threshold: 0.12 },
  );

  // Mobile nav toggle
  const navToggle = document.querySelector(".nav-toggle");
  const dropdownNav = document.querySelector(".dropdown-nav");

  if (navToggle && dropdownNav) {
    navToggle.addEventListener("click", () => {
      const isOpen = dropdownNav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", isOpen);
    });

    // Close dropdown when a link is clicked
    dropdownNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        dropdownNav.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });

    // Close dropdown when clicking outside
    document.addEventListener("click", (e) => {
      if (!navToggle.contains(e.target) && !dropdownNav.contains(e.target)) {
        dropdownNav.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  // Settings modal toggle
  const settingsModal = document.getElementById("settingsModal");
  const settingsClose = document.querySelector(".settings-close");

  if (settingsClose && settingsModal) {
    settingsClose.addEventListener("click", () => {
      settingsModal.classList.add("hidden");
    });
  }

  if (settingsModal) {
    settingsModal.addEventListener("click", (e) => {
      if (e.target === settingsModal) settingsModal.classList.add("hidden");
    });
  }

  // Theme toggle with buttons in settings
  const themeButtons = document.querySelectorAll(".theme-btn");
  function getTheme() {
    return (
      localStorage.getItem("explorenaija-theme") ||
      (window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light")
    );
  }

  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("explorenaija-theme", t);

    // Update active button
    themeButtons.forEach((btn) => {
      if (btn.dataset.theme === t) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });
  }

  if (themeButtons.length) {
    applyTheme(getTheme());
    themeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        applyTheme(btn.dataset.theme);
      });
    });
  }

  // Fetch and render attractions
  const list = await fetchAttractions();

  // Prefetch images for better performance
  if (list.length > 0) {
    prefetchGridImages(list);
  }

  const grid = document.querySelector(".attractions-grid");
  if (grid) {
    const limit = parseInt(grid.dataset.limit || "10", 10) || 10;
    renderGrid(grid, list, limit);
    // add reveal stagger
    Array.from(grid.querySelectorAll(".card")).forEach((c, i) => {
      c.classList.add("reveal");
      c.style.transitionDelay = i * 60 + "ms";
    });
  }

  const moreGrid = document.querySelector(".more-grid");
  if (moreGrid) {
    const start = 10;
    const initialLimit = parseInt(moreGrid.dataset.limit || "12", 10) || 12;
    const loadBatch = 20;

    let currentCount = start + initialLimit;
    const slice = list.slice(start, currentCount);
    renderGrid(moreGrid, slice, slice.length);

    Array.from(moreGrid.querySelectorAll(".card")).forEach((c, i) => {
      c.classList.add("reveal");
      c.style.transitionDelay = i * 60 + "ms";
      observer.observe(c);
    });

    if (list.length > currentCount) {
      const btn = document.createElement("button");
      btn.textContent = "View More Places";
      btn.className = "btn";
      btn.style.display = "block";
      btn.style.margin = "30px auto";
      btn.style.padding = "12px 24px";
      btn.style.fontSize = "1rem";

      btn.addEventListener("click", () => {
        const nextBatch = list.slice(currentCount, currentCount + loadBatch);
        nextBatch.forEach((item, i) => {
          const card = createCard(item);
          card.classList.add("reveal");
          card.style.transitionDelay = i * 50 + "ms";
          moreGrid.appendChild(card);
          observer.observe(card);
        });
        updateGridImagesFromUnsplash(nextBatch);
        currentCount += nextBatch.length;
        if (currentCount >= list.length) btn.style.display = "none";
      });
      moreGrid.parentNode.insertBefore(btn, moreGrid.nextSibling);
    }
  }

  // Dynamically update grid images from Unsplash API
  // This fetches high-quality images for each attraction and updates the cards
  if (list.length > 0) {
    updateGridImagesFromUnsplash(list);
  }

  // Quick search on home
  const quick = document.querySelector("#quickSearch");
  if (quick) {
    quick.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = (quick.q.value || "").trim();
      if (!q) return (window.location.href = "search.html");
      window.location.href = `search.html?q=${encodeURIComponent(q)}`;
    });
  }

  // Search page handling
  const searchForm = document.querySelector("#searchForm");
  if (searchForm) {
    const input = searchForm.querySelector('input[name="q"]');
    const results = document.querySelector(".search-results");
    const initial = new URLSearchParams(window.location.search).get("q") || "";
    if (initial && input) input.value = initial;

    function doSearch(q) {
      const ql = (q || "").toLowerCase();
      const found = list.filter(
        (a) =>
          (a.name || "").toLowerCase().includes(ql) ||
          (a.location || "").toLowerCase().includes(ql) ||
          (a.description || "").toLowerCase().includes(ql),
      );
      results.innerHTML = "";
      if (!found.length)
        return (results.innerHTML = '<p class="muted">No results found.</p>');

      searchForm.style.display = "none";

      renderGrid(results, found, found.length);
      Array.from(results.querySelectorAll(".card")).forEach((c, i) => {
        c.classList.add("reveal");
        c.style.transitionDelay = i * 40 + "ms";
        observer.observe(c);
      });
      // Update search results grid with Unsplash images
      if (found.length > 0) {
        updateGridImagesFromUnsplash(found);
      }
    }

    searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      doSearch(input.value);
    });
    if (initial) doSearch(initial);
  }

  // Contact form
  const contactForm = document.querySelector("#contactForm");
  if (contactForm) {
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = {
        name: contactForm.name.value,
        email: contactForm.email.value,
        subject: contactForm.subject?.value || "",
        message: contactForm.message.value,
      };
      try {
        const r = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        const json = await r.json();
        contactForm.querySelector(".response")?.remove();
        const div = document.createElement("div");
        div.className = "response success";
        div.textContent = json.message || "Submitted";
        contactForm.appendChild(div);
        contactForm.reset();
      } catch (err) {
        alert("Failed to submit. Try again.");
      }
    });
  }

  // Suggestions form
  const suggestionsForm = document.querySelector("#suggestionsForm");
  if (suggestionsForm) {
    suggestionsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = {
        name: suggestionsForm.name.value,
        email: suggestionsForm.email.value,
        placeName: suggestionsForm.placeName?.value || "",
        location: suggestionsForm.location?.value || "",
        suggestion: suggestionsForm.suggestion.value,
      };
      try {
        const r = await fetch("/api/suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        const json = await r.json();
        suggestionsForm.querySelector(".response")?.remove();
        const div = document.createElement("div");
        div.className = "response success";
        div.textContent = json.message || "Submitted";
        suggestionsForm.appendChild(div);
        suggestionsForm.reset();
      } catch (err) {
        alert("Failed to submit. Try again.");
      }
    });
  }

  // Newsletter subscribe small handler (no backend)
  const subscribe = document.querySelector(".subscribe-form");
  if (subscribe)
    subscribe.addEventListener("submit", (e) => {
      e.preventDefault();
      const msg = document.createElement("div");
      msg.className = "response success";
      msg.textContent = "Thanks — check your inbox!";
      subscribe.appendChild(msg);
      subscribe.reset();
      setTimeout(() => msg.remove(), 4000);
    });

  // Observe any initial reveal elements (like in attractions-grid)
  document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
});
