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
    icon.innerHTML = '<i class="fas fa-camera"></i>';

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
  close.innerHTML = '<i class="fas fa-times"></i>';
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

  const spinner = document.createElement("div");
  spinner.className = "lightbox-spinner";
  spinner.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i>';
  overlay.appendChild(spinner);

  const downloadBtn = document.createElement("a");
  downloadBtn.className = "lightbox-download-btn";
  downloadBtn.href = url;
  downloadBtn.innerHTML = '<i class="fas fa-download"></i> Download';
  downloadBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      let ext = "jpg";
      if (blob.type === "image/png") ext = "png";
      else if (blob.type === "image/webp") ext = "webp";
      link.download = (alt || "image").replace(/[^a-z0-9]/gi, "_") + "." + ext;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      window.open(url, "_blank");
    }
  });
  overlay.appendChild(downloadBtn);

  const img = document.createElement("img");
  img.alt = alt || "Full size image";
  img.className = "lightbox-img";
  img.style.opacity = "0";
  img.style.transition = "opacity 0.3s ease";

  img.onload = () => {
    spinner.remove();
    img.style.opacity = "1";
  };

  img.onerror = () => {
    spinner.remove();
  };

  img.src = url;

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
  let stars = "";
  for (let i = 0; i < full; i++) stars += '<i class="fas fa-star"></i>';
  for (let i = full; i < 5; i++) stars += '<i class="far fa-star"></i>';
  return stars;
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

// Helper for modern popups
function showModal(title, message, isError = false, callback = null) {
  const existing = document.getElementById("global-modal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "global-modal";
  modal.className = "settings-modal";

  const content = document.createElement("div");
  content.className = "settings-content text-center";

  const closeBtn = document.createElement("button");
  closeBtn.className = "settings-close";
  closeBtn.innerHTML = '<i class="fas fa-times"></i>';
  closeBtn.onclick = () => {
    modal.remove();
    if (callback) callback();
  };

  const icon = document.createElement("div");
  icon.className = "thank-you-icon";
  const iconClass = isError
    ? "fa-exclamation-triangle"
    : title === "Login Required"
      ? "fa-lock"
      : "fa-check-circle";
  icon.innerHTML = `<i class="fas ${iconClass}"></i>`;

  const h3 = document.createElement("h3");
  h3.textContent = title;

  const p = document.createElement("p");
  p.className = "muted mb-24";
  p.textContent = message;

  const btn = document.createElement("button");
  btn.className = "btn";
  btn.textContent = isError ? "Close" : "Continue";
  btn.onclick = () => {
    modal.remove();
    if (callback) callback();
  };

  content.appendChild(closeBtn);
  content.appendChild(icon);
  content.appendChild(h3);
  content.appendChild(p);
  content.appendChild(btn);
  modal.appendChild(content);
  document.body.appendChild(modal);

  modal.onclick = (e) => {
    if (e.target === modal) {
      modal.remove();
      if (callback) callback();
    }
  };
}

// Helper for confirmation modal
function showConfirm(title, message, onConfirm) {
  const existing = document.getElementById("global-modal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "global-modal";
  modal.className = "settings-modal";

  const content = document.createElement("div");
  content.className = "settings-content text-center";

  const closeBtn = document.createElement("button");
  closeBtn.className = "settings-close";
  closeBtn.innerHTML = '<i class="fas fa-times"></i>';
  closeBtn.onclick = () => modal.remove();

  const icon = document.createElement("div");
  icon.className = "thank-you-icon";
  icon.innerHTML = '<i class="fas fa-question-circle"></i>';

  const h3 = document.createElement("h3");
  h3.textContent = title;

  const p = document.createElement("p");
  p.className = "muted mb-24";
  p.textContent = message;

  const btnContainer = document.createElement("div");
  btnContainer.style.display = "flex";
  btnContainer.style.gap = "12px";
  btnContainer.style.justifyContent = "center";

  const cancelBtn = document.createElement("button");
  cancelBtn.className = "btn muted-btn";
  cancelBtn.textContent = "Cancel";
  cancelBtn.onclick = () => modal.remove();

  const confirmBtn = document.createElement("button");
  confirmBtn.className = "btn";
  confirmBtn.textContent = "Proceed";
  confirmBtn.onclick = () => {
    modal.remove();
    onConfirm();
  };

  btnContainer.appendChild(cancelBtn);
  btnContainer.appendChild(confirmBtn);

  content.appendChild(closeBtn);
  content.appendChild(icon);
  content.appendChild(h3);
  content.appendChild(p);
  content.appendChild(btnContainer);
  modal.appendChild(content);
  document.body.appendChild(modal);

  modal.onclick = (e) => {
    if (e.target === modal) modal.remove();
  };
}

// Helper for form modal (Account Settings)
function showFormModal(title, fields, submitLabel, onSubmit) {
  const existing = document.getElementById("global-modal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "global-modal";
  modal.className = "settings-modal";

  const content = document.createElement("div");
  content.className = "settings-content";

  const closeBtn = document.createElement("button");
  closeBtn.className = "settings-close";
  closeBtn.innerHTML = '<i class="fas fa-times"></i>';
  closeBtn.onclick = () => modal.remove();

  const h3 = document.createElement("h3");
  h3.textContent = title;
  h3.style.textAlign = "center";

  const form = document.createElement("form");
  form.className = "form";
  form.style.marginTop = "20px";

  fields.forEach((field) => {
    const group = document.createElement("div");
    group.className = "form-group";
    const label = document.createElement("label");
    label.className = "form-label";
    label.textContent = field.label;

    if (field.type === "password") {
      const wrapper = document.createElement("div");
      wrapper.className = "password-wrapper";

      const input = document.createElement("input");
      input.className = "input";
      input.type = "password";
      input.name = field.name;
      input.placeholder = field.placeholder || "";
      if (field.required) input.required = true;

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "password-toggle";
      toggle.innerHTML = '<i class="fas fa-eye"></i>';
      toggle.onclick = () => {
        const type = input.type === "password" ? "text" : "password";
        input.type = type;
        toggle.innerHTML =
          type === "password"
            ? '<i class="fas fa-eye"></i>'
            : '<i class="fas fa-eye-slash"></i>';
      };

      wrapper.appendChild(input);
      wrapper.appendChild(toggle);
      group.appendChild(label);
      group.appendChild(wrapper);
    } else {
      const input = document.createElement("input");
      input.className = "input";
      input.type = field.type || "text";
      input.name = field.name;
      input.placeholder = field.placeholder || "";
      if (field.required) input.required = true;
      if (field.value) input.value = field.value;
      group.appendChild(label);
      group.appendChild(input);
    }
    group.appendChild(label);
    form.appendChild(group);
  });

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn";
  submitBtn.style.width = "100%";
  submitBtn.textContent = submitLabel;

  form.appendChild(submitBtn);
  form.onsubmit = (e) => {
    e.preventDefault();
    onSubmit(new FormData(form), modal);
  };

  content.appendChild(closeBtn);
  content.appendChild(h3);
  content.appendChild(form);
  modal.appendChild(content);
  document.body.appendChild(modal);
}

document.addEventListener("DOMContentLoaded", async () => {
  // Auth Protection Logic
  const authUser = JSON.parse(
    localStorage.getItem("explorenaija_user") || "null",
  );
  const pageName = window.location.pathname.split("/").pop();
  const restrictedPages = ["suggestions.html", "more.html", "contact.html"];

  if (restrictedPages.includes(pageName) && !authUser) {
    window.location.href = `login.html?returnUrl=${encodeURIComponent(pageName)}`;
    return;
  } else if (!authUser) {
    const settingsMenu = document.querySelector(".settings-menu-container");
    if (settingsMenu) settingsMenu.style.display = "none";
  }

  // Password visibility toggles for static forms (Login/Register)
  document.querySelectorAll(".password-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = btn.previousElementSibling;
      if (input) {
        const type = input.type === "password" ? "text" : "password";
        input.type = type;
        btn.innerHTML =
          type === "password"
            ? '<i class="fas fa-eye"></i>'
            : '<i class="fas fa-eye-slash"></i>';
      }
    });
  });

  // Intercept navigation to restricted pages for smoother UX
  if (!authUser) {
    document.body.addEventListener("click", (e) => {
      const link = e.target.closest("a");
      if (!link) return;
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("javascript:"))
        return;

      const targetPage = href.split("/").pop().split("?")[0];
      if (restrictedPages.includes(targetPage)) {
        e.preventDefault();
        showModal(
          "Login Required",
          "Please log in to access this section.",
          false,
          () => {
            window.location.href = `login.html?returnUrl=${encodeURIComponent(targetPage)}`;
          },
        );
      }
    });
  }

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

  // Settings Dropdown Logic
  const settingsTrigger = document.querySelector(".settings-menu-trigger");
  const settingsDropdown = document.querySelector(".settings-dropdown");

  if (settingsTrigger && settingsDropdown) {
    settingsTrigger.addEventListener("click", (e) => {
      if (window.innerWidth > 980) {
        e.preventDefault();
        e.stopPropagation();
        const isExpanded =
          settingsTrigger.getAttribute("aria-expanded") === "true";
        settingsTrigger.setAttribute("aria-expanded", !isExpanded);
        settingsDropdown.classList.toggle("active");
      }
    });

    // Close when clicking outside
    document.addEventListener("click", (e) => {
      if (
        window.innerWidth > 980 &&
        !settingsTrigger.contains(e.target) &&
        !settingsDropdown.contains(e.target)
      ) {
        settingsDropdown.classList.remove("active");
        settingsTrigger.setAttribute("aria-expanded", "false");
      }
    });
  }

  // Theme toggle with buttons in settings
  const themeButtons = document.querySelectorAll(".theme-btn-small");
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

      const submitBtn = contactForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";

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
        showModal("Error", "Failed to submit. Try again.", true);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  }

  // Suggestions form
  const suggestionsForm = document.querySelector("#suggestionsForm");
  if (suggestionsForm) {
    suggestionsForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const submitBtn = suggestionsForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";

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

        if (r.ok) {
          const modal = document.getElementById("thankYouModal");
          if (modal) {
            modal.classList.remove("hidden");
          } else {
            showModal(
              "Success",
              "Thank you! Your suggestion has been received.",
            );
          }
          suggestionsForm.reset();
        } else {
          throw new Error("Submission failed");
        }
      } catch (err) {
        showModal("Error", "Failed to submit. Please try again.", true);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  }

  // Thank You Modal Logic
  const thankYouModal = document.getElementById("thankYouModal");
  if (thankYouModal) {
    const closeBtns = thankYouModal.querySelectorAll(".close-thank-you");
    closeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        thankYouModal.classList.add("hidden");
      });
    });

    thankYouModal.addEventListener("click", (e) => {
      if (e.target === thankYouModal) thankYouModal.classList.add("hidden");
    });
  }

  // Newsletter subscribe handler
  const subscribe = document.querySelector(".subscribe-form");
  if (subscribe) {
    subscribe.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = subscribe.querySelector("button");
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Subscribing...";

      const emailInput = subscribe.querySelector('input[name="email"]');
      const email = emailInput ? emailInput.value : "";

      try {
        const res = await fetch("/api/newsletter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (res.ok) {
          showModal("Success", data.message || "Thanks — check your inbox!", false);
          subscribe.reset();
        } else {
          showModal("Error", data.message || "Subscription failed", true);
        }
      } catch (err) {
        showModal("Error", "An error occurred. Please try again.", true);
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });
  }

  // Auth State Handling
  const authLink = document.getElementById("authLink");
  const user = JSON.parse(localStorage.getItem("explorenaija_user") || "null");
  const settingsPageContainer = document.getElementById("settings-page-container");

  // Show welcome message if pending
  if (user && localStorage.getItem("explorenaija_welcome_pending")) {
    localStorage.removeItem("explorenaija_welcome_pending");
    showModal("Welcome Back", `Welcome back, ${user.name}! Ready to explore?`);
  }

  if (user) {
    // Hide login link in navbar
    if (authLink) authLink.style.display = "none";

    // Define targets for settings injection (Dropdown and/or Settings Page)
    const targets = [];
    if (settingsDropdown) targets.push(settingsDropdown);
    if (settingsPageContainer) targets.push(settingsPageContainer);

    targets.forEach((target) => {
      const accountGroup = document.createElement("div");
      accountGroup.className = "settings-group";
      accountGroup.style.marginTop = "12px";
      accountGroup.innerHTML = `<div class="settings-label">Account Settings</div>`;

      // Change Username Button
      const usernameBtn = document.createElement("button");
      usernameBtn.className = "settings-btn";
      usernameBtn.innerHTML =
        '<i class="fas fa-user-edit" style="margin-right:8px"></i> Change Username';
      usernameBtn.onclick = () => {
        showFormModal(
          "Change Username",
          [
            {
              name: "name",
              label: "New Username",
              value: user.name,
              required: true,
            },
          ],
          "Update Profile",
          async (formData, modal) => {
            const token = localStorage.getItem("explorenaija_token");
            try {
              const res = await fetch("/api/auth/profile", {
                method: "PUT",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ name: formData.get("name") }),
              });
              const data = await res.json();
              if (res.ok) {
                localStorage.setItem(
                  "explorenaija_user",
                  JSON.stringify(data.user),
                );
                modal.remove();
                showModal("Success", "Username updated successfully!");
              } else {
                showModal("Error", data.message, true);
              }
            } catch (err) {
              showModal("Error", "Failed to update profile", true);
            }
          },
        );
      };

      // Change Password Button
      const passwordBtn = document.createElement("button");
      passwordBtn.className = "settings-btn";
      passwordBtn.innerHTML =
        '<i class="fas fa-key"></i> Change Password';
      passwordBtn.onclick = () => {
        showFormModal(
          "Change Password",
          [
            {
              name: "currentPassword",
              label: "Current Password",
              type: "password",
              required: true,
            },
            {
              name: "newPassword",
              label: "New Password",
              type: "password",
              required: true,
            },
          ],
          "Update Password",
          async (formData, modal) => {
            const token = localStorage.getItem("explorenaija_token");
            try {
              const res = await fetch("/api/auth/password", {
                method: "PUT",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  currentPassword: formData.get("currentPassword"),
                  newPassword: formData.get("newPassword"),
                }),
              });
              const data = await res.json();
              if (res.ok) {
                modal.remove();
                showModal(
                  "Success",
                  "Password updated successfully! Please login again.",
                  false,
                  () => {
                    localStorage.removeItem("explorenaija_user");
                    localStorage.removeItem("explorenaija_token");
                    window.location.href = "login.html";
                  },
                );
              } else {
                showModal("Error", data.message, true);
              }
            } catch (err) {
              showModal("Error", "Failed to update password", true);
            }
          },
        );
      };

      // Delete Account Button
      const deleteBtn = document.createElement("button");
      deleteBtn.className = "settings-btn";
      deleteBtn.style.color = "#ef4444";
      deleteBtn.innerHTML =
        '<i class="fas fa-trash-alt"></i> Delete Account';
      deleteBtn.onclick = () => {
        showConfirm(
          "Delete Account",
          "Are you sure? This action cannot be undone.",
          async () => {
            const token = localStorage.getItem("explorenaija_token");
            try {
              const res = await fetch("/api/auth/account", {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
              });
              if (res.ok) {
                localStorage.removeItem("explorenaija_user");
                localStorage.removeItem("explorenaija_token");
                window.location.href = "index.html";
              } else {
                showModal("Error", "Failed to delete account", true);
              }
            } catch (err) {
              showModal("Error", "An error occurred", true);
            }
          },
        );
      };

      accountGroup.appendChild(usernameBtn);
      accountGroup.appendChild(passwordBtn);
      accountGroup.appendChild(deleteBtn);
      target.appendChild(accountGroup);

      // Add logout button
      const logoutBtn = document.createElement("button");
      logoutBtn.textContent = "Logout";
      logoutBtn.className = "settings-logout-btn";
      logoutBtn.addEventListener("click", () => {
        showConfirm("Logout", "Are you sure you want to logout?", () => {
          localStorage.removeItem("explorenaija_user");
          localStorage.removeItem("explorenaija_token");
          window.location.href = "index.html";
        });
      });
      target.appendChild(logoutBtn);
    });
  }

  // Login Form
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = loginForm.querySelector("button");
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Logging in...";

      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: loginForm.email.value,
            password: loginForm.password.value,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          localStorage.setItem("explorenaija_token", data.token);
          localStorage.setItem("explorenaija_user", JSON.stringify(data.user));
          localStorage.setItem("explorenaija_welcome_pending", "true");

          const params = new URLSearchParams(window.location.search);
          const returnUrl = params.get("returnUrl");
          window.location.href = returnUrl || "index.html";
        } else {
          showModal("Login Failed", data.message || "Login failed", true);
        }
      } catch (err) {
        showModal("Error", "An error occurred. Please try again.", true);
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });
  }

  // Register Form
  const registerForm = document.getElementById("registerForm");
  if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = {
        name: registerForm.name.value,
        email: registerForm.email.value,
        password: registerForm.password.value,
      };
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (res.ok) {
        showModal(
          "Success",
          "Registration successful! Please login.",
          false,
          () => {
            window.location.href = "login.html";
          },
        );
      } else {
        showModal(
          "Registration Failed",
          json.message || "Registration failed",
          true,
        );
      }
    });
  }

  // Observe any initial reveal elements (like in attractions-grid)
  document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
});
