// Main front-end JS for ExploreNaija (modernized)

// Enhanced image loader with fallback support
function setupImageFallbacks(imgElement, placeName) {
  const originalSrc = imgElement.src;
  
  // Add loading class for visual feedback
  imgElement.classList.add('image-loading');
  
  imgElement.addEventListener('load', () => {
    imgElement.classList.remove('image-loading');
    imgElement.classList.add('image-loaded');
  });
  
  imgElement.addEventListener('error', () => {
    console.warn(`Image load failed for ${placeName}: ${originalSrc}`);
    imgElement.classList.remove('image-loading');
    imgElement.classList.add('image-error');
    
    // Try to load SVG fallback from local images
    const fallbackName = (placeName || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const fallbackSrc = `/images/${fallbackName}.svg`;
    
    if (originalSrc !== fallbackSrc) {
      imgElement.src = fallbackSrc;
    } else {
      // If SVG also fails, use a placeholder color
      imgElement.style.backgroundColor = '#E8F4F8';
      imgElement.style.display = 'block';
    }
  });
}

// Prefetch images from /api/images for grid cards (optional optimization)
async function prefetchGridImages(attractions) {
  if (attractions.length === 0) return;
  
  // Optionally prefetch images for better performance
  // This is non-blocking and improves perceived performance
  attractions.slice(0, 5).forEach(async (attraction) => {
    try {
      const query = encodeURIComponent(attraction.name + ' Nigeria');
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
  
  console.log('📸 Starting Unsplash image updates for attractions...');
  
  // Process each attraction in parallel for faster loading
  const promises = attractions.map(async (attraction) => {
    try {
      // Fetch images from our backend /api/images endpoint
      // This keeps the Unsplash API key secure on the server
      const query = encodeURIComponent(attraction.name + ' Nigeria');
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
          photographer: firstImage.photographer
        };
      }
      return null;
    } catch (err) {
      console.error(`Error fetching images for ${attraction.name}:`, err.message);
      return null;
    }
  });
  
  // Wait for all image fetches to complete
  const imageResults = await Promise.all(promises);
  
  // Filter out failed requests
  const successfulImages = imageResults.filter(result => result !== null);
  
  if (successfulImages.length === 0) {
    console.log('⚠️ No Unsplash images found. Using fallback images.');
    // Show subtle notification to user
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #fbbf24;
      color: #78350f;
      padding: 12px 16px;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
      z-index: 9000;
      max-width: 300px;
    `;
    notification.textContent = '⚠️ Could not load live images. Using cached versions.';
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 4000);
    return;
  }
  
  console.log(`✓ Successfully fetched ${successfulImages.length} Unsplash images`);
  
  // Helper function to update cards in a specific grid
  function updateCardsInGrid(gridSelector) {
    const cards = document.querySelectorAll(`${gridSelector} .card`);
    cards.forEach((card) => {
      const imgElement = card.querySelector('img');
      if (!imgElement) return;
      
      // Try to match card by attraction name
      const cardHeading = card.querySelector('h4');
      if (!cardHeading) return;
      
      const cardName = cardHeading.textContent.trim();
      const imageData = successfulImages.find(img => img.attractionName === cardName);
      
      if (!imageData) {
        // Add subtle "no image" indicator for cards without Unsplash data
        imgElement.style.opacity = '0.8';
        imgElement.title = 'Using cached image (live images unavailable)';
        return;
      }
      
      // Store original source as data attribute for reference
      imgElement.dataset.originalSrc = imgElement.src;
      imgElement.dataset.fallbackSrc = imgElement.src;
      
      // Update to Unsplash image with high quality
      imgElement.src = imageData.imageUrl;
      imgElement.alt = `${imageData.attractionName} from Unsplash`;
      
      // Add data attributes for potential future use (e.g., linking to Unsplash)
      imgElement.dataset.unsplashUrl = imageData.unsplashUrl;
      imgElement.dataset.photographer = imageData.photographer;
      
      // Reset loading state and setup new fallback
      imgElement.classList.remove('image-loaded', 'image-error');
      setupImageFallbacks(imgElement, imageData.attractionName);
      
      console.log(`✓ Updated image for ${imageData.attractionName}`);
    });
  }
  
  // Update all grids (.attractions-grid, .more-grid, .search-results)
  updateCardsInGrid('.attractions-grid');
  updateCardsInGrid('.more-grid');
  updateCardsInGrid('.search-results');
}

async function fetchAttractions() {
  try {
    const res = await fetch('/api/attractions');
    if (!res.ok) throw new Error('Failed to load attractions');
    return res.json();
  } catch (err) {
    console.warn('Fetch failed, returning empty list —', err.message);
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
    const modal = document.createElement('div');
    modal.className = 'error-modal';
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.7);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 9999;
      padding: 20px;
    `;

    const content = document.createElement('div');
    content.style.cssText = `
      background: white;
      border-radius: 12px;
      padding: 30px;
      max-width: 400px;
      text-align: center;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
    `;

    const icon = document.createElement('div');
    icon.style.cssText = `
      font-size: 48px;
      margin-bottom: 16px;
    `;
    icon.textContent = '📷';

    const title = document.createElement('h3');
    title.style.cssText = `
      margin: 0 0 12px 0;
      color: #1f2937;
      font-size: 18px;
    `;
    title.textContent = 'Images Unavailable';

    const message = document.createElement('p');
    message.style.cssText = `
      margin: 0 0 20px 0;
      color: #6b7280;
      font-size: 14px;
      line-height: 1.6;
    `;
    message.textContent = `We couldn't load live images for "${placeName}" right now. This might be due to API rate limits or connectivity issues. Please try again in a moment!`;

    const closeBtn = document.createElement('button');
    closeBtn.textContent = 'Got it';
    closeBtn.style.cssText = `
      padding: 10px 24px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 600;
      font-size: 14px;
      transition: opacity 0.3s ease;
    `;
    closeBtn.addEventListener('mouseover', () => closeBtn.style.opacity = '0.8');
    closeBtn.addEventListener('mouseout', () => closeBtn.style.opacity = '1');
    closeBtn.addEventListener('click', () => modal.remove());

    content.appendChild(icon);
    content.appendChild(title);
    content.appendChild(message);
    content.appendChild(closeBtn);
    modal.appendChild(content);
    document.body.appendChild(modal);

    // Close on escape or click outside
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        modal.remove();
        document.removeEventListener('keydown', handleEscape);
      }
    };
    document.addEventListener('keydown', handleEscape);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
        document.removeEventListener('keydown', handleEscape);
      }
    });
    return;
  }

  // Create a simple modal to display images
  const modal = document.createElement('div');
  modal.className = 'image-gallery-modal';
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.8);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    padding: 20px;
    overflow-y: auto;
  `;

  const close = document.createElement('button');
  close.textContent = '✕ Close';
  close.style.cssText = `
    position: absolute;
    top: 20px;
    right: 20px;
    padding: 10px 20px;
    background: #ff6b6b;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-weight: 600;
    font-size: 16px;
  `;
  close.addEventListener('click', () => modal.remove());

  const title = document.createElement('h2');
  title.textContent = `Images for ${placeName}`;
  title.style.cssText = `
    color: white;
    margin-bottom: 20px;
    text-align: center;
    width: 100%;
  `;

  const gallery = document.createElement('div');
  gallery.style.cssText = `
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 15px;
    max-width: 1200px;
    width: 100%;
  `;

  images.forEach(image => {
    const imgContainer = document.createElement('div');
    imgContainer.style.cssText = `
      background: white;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    `;

    const img = document.createElement('img');
    img.src = image.thumb;
    img.alt = image.alt;
    img.style.cssText = `
      width: 100%;
      height: 250px;
      object-fit: cover;
      display: block;
      cursor: pointer;
    `;
    img.addEventListener('click', () => {
      window.open(image.unsplashUrl, '_blank');
    });

    const info = document.createElement('div');
    info.style.cssText = `
      padding: 12px;
      font-size: 13px;
      color: #333;
    `;

    const photoBy = document.createElement('p');
    photoBy.style.margin = '0 0 6px 0';
    photoBy.innerHTML = `<strong>Photo by:</strong> <a href="${image.photographerUrl}" target="_blank" style="color: #0066cc; text-decoration: none;">${escapeHtml(image.photographer)}</a>`;

    const altText = document.createElement('p');
    altText.style.margin = '0';
    altText.textContent = image.alt;
    altText.style.fontSize = '12px';
    altText.style.color = '#666';

    info.appendChild(photoBy);
    info.appendChild(altText);

    imgContainer.appendChild(img);
    imgContainer.appendChild(info);
    gallery.appendChild(imgContainer);
  });

  modal.appendChild(close);
  modal.appendChild(title);
  modal.appendChild(gallery);
  document.body.appendChild(modal);

  // Close modal on Escape key
  const handleEscape = (e) => {
    if (e.key === 'Escape') {
      modal.remove();
      document.removeEventListener('keydown', handleEscape);
    }
  };
  document.addEventListener('keydown', handleEscape);
}

// Example: Fetch images for specific Nigerian attractions from /api/images
// This demonstrates how to use the /api/images endpoint with real place names
async function exampleFetchImages() {
  const attractions = ['Zuma Rock', 'Obudu Mountain Resort', 'Olumo Rock'];
  
  console.log('Example: Fetching images for Nigerian attractions via /api/images...');
  
  for (const place of attractions) {
    try {
      const query = encodeURIComponent(place + ' Nigeria');
      const res = await fetch(`/api/images?place=${query}`);
      const data = await res.json();
      
      console.log(`✓ ${place}:`, data);
      // Example output:
      // {
      //   place: "Zuma Rock Nigeria",
      //   count: 5,
      //   images: [
      //     { url: "...", thumb: "...", alt: "...", photographer: "...", photographerUrl: "...", unsplashUrl: "..." },
      //     ...
      //   ],
      //   message: "Found 5 image(s) for 'Zuma Rock Nigeria'"
      // }
    } catch (err) {
      console.error(`✗ ${place}:`, err.message);
    }
  }
}

// Helper: Create a demo button to trigger image fetch examples
function addExampleButton() {
  const exampleBtn = document.createElement('button');
  exampleBtn.textContent = 'Load Example Images (Demo)';
  exampleBtn.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    padding: 12px 20px;
    background: #4ECDC4;
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-weight: 600;
    font-size: 14px;
    z-index: 1000;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    transition: background 0.3s ease;
  `;
  exampleBtn.addEventListener('mouseover', () => exampleBtn.style.background = '#45B7D1');
  exampleBtn.addEventListener('mouseout', () => exampleBtn.style.background = '#4ECDC4');
  exampleBtn.addEventListener('click', () => {
    exampleBtn.disabled = true;
    exampleBtn.textContent = 'Loading...';
    exampleFetchImages().then(() => {
      exampleBtn.textContent = 'Check Console (F12) for Results';
      setTimeout(() => {
        exampleBtn.textContent = 'Load Example Images (Demo)';
        exampleBtn.disabled = false;
      }, 3000);
    });
  });
  document.body.appendChild(exampleBtn);
}

// Click handler to fetch and display images for a place
async function handleImageClick(event, placeName) {
  event.preventDefault();
  const button = event.target;
  button.disabled = true;
  button.textContent = '⏳ Loading...';

  try {
    const images = await fetchImages(placeName);
    showImageGallery(placeName, images);
  } catch (err) {
    console.error('Error fetching images:', err);
    // Show friendly error notification
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      background: #ef4444;
      color: white;
      padding: 14px 18px;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      z-index: 9000;
      max-width: 300px;
    `;
    notification.textContent = '❌ Could not load images. Please try again later.';
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 4000);
  } finally {
    button.disabled = false;
    button.textContent = 'View More Images';
  }
}

function renderStars(rating) {
  const full = Math.round(rating);
  return '★'.repeat(full) + '☆'.repeat(Math.max(0, 5 - full));
}

function escapeHtml(text){
  if (!text) return '';
  return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function createCard(item){
  const card = document.createElement('article');
  card.className = 'card';

  // Image element with enhanced fallback handling
  const img = document.createElement('img');
  const src = item.image || '/images/placeholder.jpg';
  img.src = src;
  img.alt = escapeHtml(item.name || '');
  img.loading = 'lazy';
  
  // Setup enhanced image fallback and loading states
  setupImageFallbacks(img, item.name);
  
  const content = document.createElement('div');
  content.className = 'card-content';

  const h4 = document.createElement('h4');
  h4.innerHTML = `${escapeHtml(item.name)} <small style="color:var(--muted);font-weight:600">— ${escapeHtml(item.location)}</small>`;

  const p = document.createElement('p');
  p.textContent = item.description || '';

  const stars = document.createElement('div');
  stars.className = 'stars';
  stars.setAttribute('aria-label', 'Rating');
  stars.innerHTML = `${renderStars(item.rating)} <span style="font-weight:600;color:#0f172a">${(item.rating||0).toFixed(1)}/5</span>`;

  // Add "View More Images" button
  const viewImagesBtn = document.createElement('button');
  viewImagesBtn.textContent = 'View More Images';
  viewImagesBtn.style.cssText = `
    margin-top: 12px;
    padding: 8px 16px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-weight: 600;
    font-size: 13px;
    transition: opacity 0.3s ease;
  `;
  viewImagesBtn.addEventListener('mouseover', () => viewImagesBtn.style.opacity = '0.8');
  viewImagesBtn.addEventListener('mouseout', () => viewImagesBtn.style.opacity = '1');
  viewImagesBtn.addEventListener('click', (e) => handleImageClick(e, item.name));

  content.appendChild(h4);
  content.appendChild(p);
  content.appendChild(stars);
  content.appendChild(viewImagesBtn);

  card.appendChild(img);
  card.appendChild(content);
  return card;
}

function renderGrid(container, list, limit){
  container.innerHTML = '';
  const items = (limit && list.length>limit) ? list.slice(0,limit) : list;
  items.forEach(i => container.appendChild(createCard(i)));
}

document.addEventListener('DOMContentLoaded', async () => {
  // Mobile nav toggle
  const navToggle = document.querySelector('.nav-toggle');
  const dropdownNav = document.querySelector('.dropdown-nav');
  
  if (navToggle && dropdownNav) {
    navToggle.addEventListener('click', () => {
      const isOpen = dropdownNav.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', isOpen);
    });
    
    // Close dropdown when a link is clicked
    dropdownNav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        dropdownNav.classList.remove('open');
        navToggle.setAttribute('aria-expanded', 'false');
      });
    });
    
    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
      if (!navToggle.contains(e.target) && !dropdownNav.contains(e.target)) {
        dropdownNav.classList.remove('open');
        navToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Settings modal toggle
  const settingsModal = document.getElementById('settingsModal');
  const settingsClose = document.querySelector('.settings-close');
  
  if (settingsClose && settingsModal) {
    settingsClose.addEventListener('click', () => {
      settingsModal.classList.add('hidden');
    });
  }
  
  if (settingsModal) {
    settingsModal.addEventListener('click', (e) => {
      if (e.target === settingsModal) settingsModal.classList.add('hidden');
    });
  }

  // Theme toggle with buttons in settings
  const themeButtons = document.querySelectorAll('.theme-btn');
  function getTheme(){
    return localStorage.getItem('explorenaija-theme') || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  
  function applyTheme(t){
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('explorenaija-theme', t);
    
    // Update active button
    themeButtons.forEach(btn => {
      if (btn.dataset.theme === t) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }
  
  if (themeButtons.length) {
    applyTheme(getTheme());
    themeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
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

  const grid = document.querySelector('.attractions-grid');
  if (grid) {
    const limit = parseInt(grid.dataset.limit || '10', 10) || 10;
    renderGrid(grid, list, limit);
    // add reveal stagger
    Array.from(grid.querySelectorAll('.card')).forEach((c, i) => { c.classList.add('reveal'); c.style.transitionDelay = (i * 60) + 'ms'; });
  }

  const moreGrid = document.querySelector('.more-grid');
  if (moreGrid) {
    const start = 10;
    const limit = parseInt(moreGrid.dataset.limit || '12', 10) || 12;
    const slice = list.slice(start, start + limit);
    renderGrid(moreGrid, slice, slice.length);
    Array.from(moreGrid.querySelectorAll('.card')).forEach((c, i) => { c.classList.add('reveal'); c.style.transitionDelay = (i * 60) + 'ms'; });
  }

  // Dynamically update grid images from Unsplash API
  // This fetches high-quality images for each attraction and updates the cards
  if (list.length > 0) {
    updateGridImagesFromUnsplash(list);
  }

  // Quick search on home
  const quick = document.querySelector('#quickSearch');
  if (quick) {
    quick.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = (quick.q.value || '').trim();
      if (!q) return window.location.href = 'search.html';
      window.location.href = `search.html?q=${encodeURIComponent(q)}`;
    });
  }

  // Search page handling
  const searchForm = document.querySelector('#searchForm');
  if (searchForm) {
    const input = searchForm.querySelector('input[name="q"]');
    const results = document.querySelector('.search-results');
    const initial = new URLSearchParams(window.location.search).get('q') || '';
    if (initial && input) input.value = initial;

    function doSearch(q){
      const ql = (q||'').toLowerCase();
      const found = list.filter(a => (a.name||'').toLowerCase().includes(ql) || (a.location||'').toLowerCase().includes(ql) || (a.description||'').toLowerCase().includes(ql));
      results.innerHTML = '';
      if (!found.length) return results.innerHTML = '<p class="muted">No results found.</p>';
      renderGrid(results, found, found.length);
      Array.from(results.querySelectorAll('.card')).forEach((c, i) => { c.classList.add('reveal'); c.style.transitionDelay = (i * 40) + 'ms'; });
      // Update search results grid with Unsplash images
      if (found.length > 0) {
        updateGridImagesFromUnsplash(found);
      }
    }

    searchForm.addEventListener('submit', (e) => { e.preventDefault(); doSearch(input.value); });
    if (initial) doSearch(initial);
  }

  // Contact form
  const contactForm = document.querySelector('#contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = { name: contactForm.name.value, email: contactForm.email.value, subject: contactForm.subject?.value||'', message: contactForm.message.value };
      try {
        const r = await fetch('/api/contact', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data) });
        const json = await r.json();
        contactForm.querySelector('.response')?.remove();
        const div = document.createElement('div'); div.className='response success'; div.textContent = json.message || 'Submitted'; contactForm.appendChild(div); contactForm.reset();
      } catch (err) { alert('Failed to submit. Try again.'); }
    });
  }

  // Suggestions form
  const suggestionsForm = document.querySelector('#suggestionsForm');
  if (suggestionsForm) {
    suggestionsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = {
        name: suggestionsForm.name.value,
        email: suggestionsForm.email.value,
        placeName: suggestionsForm.placeName?.value || '',
        location: suggestionsForm.location?.value || '',
        suggestion: suggestionsForm.suggestion.value
      };
      try {
        const r = await fetch('/api/suggestions', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data) });
        const json = await r.json();
        suggestionsForm.querySelector('.response')?.remove();
        const div = document.createElement('div'); div.className='response success'; div.textContent = json.message || 'Submitted'; suggestionsForm.appendChild(div); suggestionsForm.reset();
      } catch (err) { alert('Failed to submit. Try again.'); }
    });
  }

  // Newsletter subscribe small handler (no backend)
  const subscribe = document.querySelector('.subscribe-form');
  if (subscribe) subscribe.addEventListener('submit', (e) => { e.preventDefault(); const msg = document.createElement('div'); msg.className='response success'; msg.textContent='Thanks — check your inbox!'; subscribe.appendChild(msg); subscribe.reset(); setTimeout(()=>msg.remove(),4000); });

  // Add example demo button to show /api/images endpoint usage
  addExampleButton();

  // IntersectionObserver to reveal elements when visible
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('visible'); observer.unobserve(en.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
});
