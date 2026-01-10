const express = require('express');
const path = require('path');
const fs = require('fs');
const https = require('https');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');

// Load environment variables from .env
require('dotenv').config();

// Initialize Unsplash client (optional, only if API key is provided)
let unsplash = null;
if (process.env.UNSPLASH_ACCESS_KEY) {
  try {
    const { createApi } = require('unsplash-js');
    unsplash = createApi({ accessKey: process.env.UNSPLASH_ACCESS_KEY });
  } catch (err) {
    console.warn('Unsplash API initialization failed:', err.message);
  }
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());// Serve static public files
app.use(express.static(path.join(__dirname, 'Public')));

// Helper to read/write data
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

const ATTRACTIONS_FILE = path.join(DATA_DIR, 'attractions.json');
const SUGGESTIONS_FILE = path.join(DATA_DIR, 'suggestions.json');
const CONTACTS_FILE = path.join(DATA_DIR, 'contacts.json');

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, 'utf8');
    return JSON.parse(raw || 'null') || fallback;
  } catch (err) {
    console.error('readJson error', err);
    return fallback;
  }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

// API: GET /api/attractions
app.get('/api/attractions', (req, res) => {
  const items = readJson(ATTRACTIONS_FILE, []);
  res.json(items);
});

// API: GET /api/images?place=<place_name>
// Returns an array of image URLs from Unsplash for a given place
app.get('/api/images', async (req, res) => {
  const place = req.query.place || '';

  // Validate input
  if (!place || place.trim().length === 0) {
    return res.status(400).json({
      error: 'Missing required query parameter',
      message: 'Please provide a "place" query parameter (e.g., /api/images?place=Olumo%20Rock)',
      example: '/api/images?place=Olumo+Rock+Nigeria'
    });
  }

  // Check if Unsplash API is configured
  if (!unsplash) {
    return res.status(503).json({
      error: 'Unsplash API not configured',
      message: 'UNSPLASH_ACCESS_KEY environment variable is missing or invalid. Image search is unavailable.'
    });
  }

  try {
    console.log(`Searching Unsplash for: "${place}"`);
    
    // Query Unsplash API for photos matching the place
    const result = await unsplash.search.getPhotos({
      query: place,
      perPage: 10, // Request up to 10 images
      orderBy: 'relevant'
    });

    // Handle API response
    if (result.type === 'error') {
      console.error('Unsplash API error:', result.errors);
      return res.status(500).json({
        error: 'Unsplash API error',
        message: 'Failed to search Unsplash. Please try again later.',
        details: result.errors || []
      });
    }

    // Extract successful response
    if (result.type === 'success' && result.response && result.response.results) {
      const photos = result.response.results;
      
      if (photos.length === 0) {
        return res.json({
          place: place,
          count: 0,
          images: [],
          message: `No images found for "${place}"`
        });
      }

      // Map photos to image URLs with metadata
      const images = photos.map(photo => ({
        url: photo.urls.regular,       // Full-size image URL
        thumb: photo.urls.thumb,       // Thumbnail URL
        alt: photo.alt_description || photo.description || 'Tourist attraction',
        photographer: photo.user.name,
        photographerUrl: photo.user.links.html,
        unsplashUrl: photo.links.html
      }));

      return res.json({
        place: place,
        count: images.length,
        images: images,
        message: `Found ${images.length} image(s) for "${place}"`
      });
    }

    // Unexpected response type
    console.warn('Unexpected Unsplash response:', result);
    return res.status(500).json({
      error: 'Unexpected API response',
      message: 'The Unsplash API returned an unexpected response format.'
    });

  } catch (err) {
    console.error('Error fetching images from Unsplash:', err.message);
    return res.status(500).json({
      error: 'Internal server error',
      message: 'An error occurred while searching for images. Please try again later.',
      details: err.message
    });
  }
});

// API: POST /api/contact
app.post('/api/contact', (req, res) => {
  const { name, email, subject, message } = req.body || {};
  if (!email || !message) return res.status(400).json({ message: 'Missing required fields' });
  const contacts = readJson(CONTACTS_FILE, []);
  const entry = { id: uuidv4(), name: name || '', email, subject: subject || '', message, created: new Date().toISOString() };
  contacts.unshift(entry);
  writeJson(CONTACTS_FILE, contacts);
  res.json({ message: 'Thank you — your message was received.' });
});

// API: POST /api/suggestions
app.post('/api/suggestions', (req, res) => {
  const { name, email, placeName, location, suggestion } = req.body || {};
  if (!placeName || !location || !suggestion) return res.status(400).json({ message: 'Missing required fields' });
  const suggestions = readJson(SUGGESTIONS_FILE, []);
  const entry = { id: uuidv4(), name: name || '', email: email || '', placeName, location, suggestion, created: new Date().toISOString() };
  suggestions.unshift(entry);
  writeJson(SUGGESTIONS_FILE, suggestions);
  res.json({ message: 'Thanks — suggestion received. We will review it.' });
});

// Admin helper to add an attraction (for development only)
app.post('/api/admin/add-attraction', (req, res) => {
  const body = req.body || {};
  const items = readJson(ATTRACTIONS_FILE, []);
  const item = {
    id: uuidv4(),
    name: body.name || 'Untitled',
    location: body.location || '',
    description: body.description || '',
    image: body.image || '/images/placeholder.jpg',
    rating: typeof body.rating === 'number' ? body.rating : 4.0,
    created: new Date().toISOString()
  };
  items.unshift(item);
  writeJson(ATTRACTIONS_FILE, items);
  res.json(item);
});

// Ensure there's a default attractions file with some sample data
if (!fs.existsSync(ATTRACTIONS_FILE)) {
  const sample = [
    { id: uuidv4(), name: 'Olumo Rock', location: 'Abeokuta, Ogun', description: 'Historic granite rock with panoramic views and stair climbs to lookout points.', image: '/images/olumo.jpg', rating: 4.6 },
    { id: uuidv4(), name: 'Yankari Game Reserve', location: 'Bauchi', description: 'Large wildlife reserve with hot springs and guided game drives.', image: '/images/yankari.jpg', rating: 4.5 },
    { id: uuidv4(), name: 'Nike Art Gallery', location: 'Lagos', description: 'Vibrant art gallery showcasing contemporary and traditional Nigerian art.', image: '/images/nike-gallery.jpg', rating: 4.3 },
    { id: uuidv4(), name: 'Obudu Mountain Resort', location: 'Cross River', description: 'Scenic mountain resort with cable car, temperate climate and panoramic views.', image: '/images/obudu.jpg', rating: 4.7 },
    { id: uuidv4(), name: 'Zuma Rock', location: 'Gwagwalada, Abuja', description: 'Iconic natural monolith often called the "Gateway to Abuja". Great for photos and short hikes.', image: '/images/zuma.jpg', rating: 4.2 },
    { id: uuidv4(), name: 'Awhum Waterfall & Cave', location: 'Enugu', description: 'Tall waterfall with a nearby cave; peaceful spot for nature walks and photography.', image: '/images/awhum.jpg', rating: 4.4 },
    { id: uuidv4(), name: 'Erin-Ijesha (Olumirin) Waterfall', location: 'Osun', description: 'Multi-tiered waterfall with crystal-clear pools and scenic hiking routes.', image: '/images/erinijesha.jpg', rating: 4.5 },
    { id: uuidv4(), name: 'Tarkwa Bay Beach', location: 'Lagos', description: 'Calm sheltered beach accessible by boat — popular for swimming and relaxation.', image: '/images/tarkwa.jpg', rating: 4.1 },
    { id: uuidv4(), name: 'Ogbunike Caves', location: 'Anambra', description: 'Ancient karst cave system with cultural significance and guided tours available.', image: '/images/ogbunike.jpg', rating: 4.3 },
    { id: uuidv4(), name: 'Idanre Hills', location: 'Ondo', description: 'Dramatic hills with ancient settlements, panoramic views and historic sites.', image: '/images/idanre.jpg', rating: 4.6 }
  ];
  writeJson(ATTRACTIONS_FILE, sample);
}

// Generate a simple SVG placeholder for an attraction
function generatePlaceholderSvg(name, seed) {
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F'];
  const color = colors[seed % colors.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <rect width="400" height="300" fill="${color}"/>
  <text x="200" y="150" font-size="24" font-weight="bold" text-anchor="middle" dominant-baseline="middle" fill="white">${name}</text>
</svg>`;
}

// Fetch image URL from Unsplash API using authenticated request
async function fetchUnsplashImage(query) {
  if (!unsplash) return null;
  try {
    const result = await unsplash.search.getPhotos({ query, perPage: 1, orderBy: 'relevant' });
    if (result.type === 'success' && result.response && result.response.results && result.response.results.length) {
      const photo = result.response.results[0];
      return photo.urls.regular; // Returns full-size photo URL
    }
    return null;
  } catch (err) {
    console.warn(`Unsplash API search failed for "${query}":`, err.message);
    return null;
  }
}

// Download helper that follows redirects, supports http/https, and returns final path
function downloadImage(url, dest, attempt = 1) {
  const urlModule = require('url');
  const http = require('http');
  const httpsLib = require('https');

  return new Promise((resolve, reject) => {
    if (attempt > 5) return reject(new Error('Max redirects exceeded'));

    let parsed;
    try {
      parsed = urlModule.parse(url);
    } catch (err) {
      return reject(err);
    }

    const client = parsed.protocol === 'http:' ? http : httpsLib;

    const req = client.get(url, { timeout: 15000 }, (res) => {
      // Follow redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const nextUrl = res.headers.location.startsWith('http') ? res.headers.location : urlModule.resolve(url, res.headers.location);
        return downloadImage(nextUrl, dest, attempt + 1).then(resolve).catch(reject);
      }

      if (res.statusCode !== 200) {
        return reject(new Error(`Status ${res.statusCode}`));
      }

      // Ensure images directory exists
      const dir = path.dirname(dest);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      // Determine extension from content-type
      const ct = (res.headers['content-type'] || '').toLowerCase();
      let ext = path.extname(dest).toLowerCase();
      if (!ext) {
        if (ct.includes('svg')) ext = '.svg';
        else if (ct.includes('png')) ext = '.png';
        else if (ct.includes('jpeg') || ct.includes('jpg')) ext = '.jpg';
        else if (ct.includes('gif')) ext = '.gif';
        else ext = '';
      }

      let finalDest = dest;
      if (ext && path.extname(dest).toLowerCase() !== ext) {
        finalDest = path.join(dir, path.basename(dest, path.extname(dest)) + ext);
      }

      const file = fs.createWriteStream(finalDest);
      res.pipe(file);

      file.on('finish', () => {
        file.close(() => resolve(finalDest));
      });
      file.on('error', (err) => {
        try { fs.unlinkSync(finalDest); } catch (e) {}
        reject(err);
      });
    });

    req.on('error', reject);
    req.on('timeout', function() {
      req.destroy();
      reject(new Error('Download timeout'));
    });
  });
}

// Ensure attraction images exist locally; if missing, fetch from Unsplash Source or generate placeholder
async function ensureAttractionImages() {
  try {
    const items = readJson(ATTRACTIONS_FILE, []);
    const imagesDir = path.join(__dirname, 'Public', 'images');
    if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      if (!item.image) continue;
      
      const rel = item.image.startsWith('/') ? item.image.slice(1) : item.image;
      const localPath = path.join(__dirname, rel);
      if (fs.existsSync(localPath)) continue; // already present

      const filename = path.basename(rel) || (item.id + '.jpg');
      const dest = path.join(imagesDir, filename);
      const queryRaw = `${item.name} ${item.location} Nigeria`;

      console.log(`[${idx + 1}/${items.length}] Fetching image for ${item.name}...`);

      let gotImage = false;

      // Try Unsplash API first (if authenticated)
      if (unsplash) {
        const queryRaw = `${item.name} ${item.location} Nigeria`;
        try {
          console.log(`  → Querying Unsplash API for "${queryRaw}"...`);
          const imageUrl = await fetchUnsplashImage(queryRaw);
          if (imageUrl) {
            try {
              const finalPath = await downloadImage(imageUrl, dest);
              const finalName = path.basename(finalPath);
              console.log(`  ✓ Downloaded from Unsplash API: ${finalName}`);
              item.image = `/images/${finalName}`;
              gotImage = true;
            } catch (dlErr) {
              console.warn(`  ✗ Download from Unsplash failed: ${dlErr && dlErr.message ? dlErr.message : dlErr}`);
            }
          } else {
            console.log(`  → No image found on Unsplash for "${queryRaw}"`);
          }
        } catch (err) {
          console.warn(`  ✗ Unsplash API error: ${err && err.message ? err.message : err}`);
        }
      }

      // If still no image, generate placeholder SVG
      if (!gotImage) {
        console.log(`  → Generating placeholder SVG for ${item.name}...`);
        try {
          const svgDest = path.join(imagesDir, filename.replace('.jpg', '.svg'));
          fs.writeFileSync(svgDest, generatePlaceholderSvg(item.name, idx), 'utf8');
          item.image = `/images/${filename.replace('.jpg', '.svg')}`;
          console.log(`  ✓ Created placeholder: ${filename.replace('.jpg', '.svg')}`);
        } catch (svgErr) {
          console.error(`  ✗ Placeholder creation failed:`, svgErr && svgErr.message ? svgErr.message : svgErr);
        }
      }
    }

    writeJson(ATTRACTIONS_FILE, items);
    console.log('\n✓ Image setup complete. Ready to serve attractions.\n');
  } catch (err) {
    console.error('ensureAttractionImages error', err);
  }
}

// Start server with retry on EADDRINUSE, then run image setup in background
function startServer(port, attempts = 0) {
  const server = app.listen(port, () => console.log(`ExploreNaija server running on http://localhost:${port}`));
  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && attempts < 5) {
      const next = port + 1;
      console.warn(`Port ${port} in use — trying ${next}...`);
      setTimeout(() => startServer(next, attempts + 1), 300);
    } else {
      console.error('Failed to start server:', err);
      process.exit(1);
    }
  });
}

startServer(PORT);

ensureAttractionImages().then(() => {
  console.log('Image setup finished');
}).catch((err) => {
  console.error('Startup image step failed', err);
});
