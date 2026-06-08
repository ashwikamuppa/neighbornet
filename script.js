// ===================== ROLE SELECTION =====================
function customerRole() {
  document.getElementById("addressBox").style.display = "flex";
  // Ensure map tiles render fully after modal becomes visible
  setTimeout(() => {
    if (!leafletMap) initMap();
    else leafletMap.invalidateSize();
  }, 250);
}
function workerRole() {
  window.location.href = "register.html";
}

// ===================== COOK TYPE TOGGLE =====================
document.getElementById("category")?.addEventListener("change", function () {
  document.getElementById("cookType").style.display =
    this.value === "Cook" ? "block" : "none";
});

// ===================== WORKER REGISTRATION =====================
document.getElementById("workerForm")?.addEventListener("submit", function (e) {
  e.preventDefault();
  const worker = {
    name:         document.getElementById("wname").value.trim(),
    phone:        document.getElementById("wphone").value.trim(),
    gender:       document.querySelector('input[name="gender"]:checked')?.value || "",
    category:     document.getElementById("category").value,
    cookType:     document.querySelector('input[name="cook"]:checked')?.value || "",
    languages:    [...document.querySelectorAll('input[name="language"]:checked')].map(l => l.value),
    house:        document.getElementById("house").value.trim(),
    street:       document.getElementById("street").value.trim(),
    area:         document.getElementById("warea").value.trim(),
    experience:     parseInt(document.getElementById("exp").value) || 0,
    availability:   document.getElementById("availability").value,
    aadhaar_number: document.getElementById("verifiedAadhaarNum")?.value || ""
  };
  if (!worker.aadhaar_number) {
    alert("⚠️ Aadhaar verification is required before registering. Please go back and verify your Aadhaar.");
    return;
  }
  if (!worker.name || !worker.phone || !worker.category || !worker.area) {
    alert("⚠️ " + (T[currentLang]?.alert_fill || "Please fill in Name, Phone, Profession and Area."));
    return;
  }
  const btn = document.getElementById("registerButton");
  btn.disabled = true;
  btn.textContent = T[currentLang]?.registering || "Registering...";
  fetch("api.php?action=register_worker", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(worker)
  })
  .then(r => r.text())
  .then(text => {
    const data = JSON.parse(text);
    if (data.success) {
      // Show availability modal so worker can set status right after registering
      if (typeof showAvailModal === "function") {
        showAvailModal(data.id, worker.phone || "");
      } else {
        alert("✅ " + (T[currentLang]?.reg_success || "Worker Registered Successfully! ID: ") + data.id);
        window.location.href = "dashboard.html";
      }
    } else {
      alert("❌ Error: " + data.error);
    }
  })
  .catch(err => alert("❌ Network/parse error: " + err.message))
  .finally(() => {
    btn.disabled = false;
    btn.textContent = T[currentLang]?.registerButton || "Register Worker";
  });
});

// ===================== MAP / GEOLOCATION =====================
let leafletMap     = null;
let markerLayer    = null;
let pickedLat      = null;
let pickedLng      = null;
let pickedLocality = null;

// ── Custom orange map pin ──────────────────────────────────────
function getOrangeIcon() {
  return L.divIcon({
    className: "",
    html: `<div style="
      width:32px;height:40px;
      background:linear-gradient(135deg,#ff7a00,#e06000);
      border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      border:3px solid #fff;
      box-shadow:0 3px 10px rgba(0,0,0,0.3);
    "><div style="
      width:10px;height:10px;background:#fff;
      border-radius:50%;position:absolute;
      top:8px;left:8px;
    "></div></div>`,
    iconSize: [32, 40],
    iconAnchor: [16, 40],
    popupAnchor: [0, -42]
  });
}

function initMap() {
  const mapDiv = document.getElementById("mapContainer");
  if (!mapDiv || leafletMap) return;

  // Create map centred on Hyderabad
  leafletMap = L.map("mapContainer", { zoomControl: true }).setView([17.385, 78.4867], 13);
  window._leafletMap = leafletMap;

  // CartoDB Positron — crisp, modern, loads fully
  L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
    attribution: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> © <a href='https://carto.com/attributions'>CARTO</a>",
    subdomains: "abcd",
    maxZoom: 19
  }).addTo(leafletMap);

  markerLayer = L.layerGroup().addTo(leafletMap);

  // Fix grey tiles — invalidate size after modal is visible
  setTimeout(() => { leafletMap.invalidateSize(); }, 200);

  leafletMap.on("click", function (e) {
    placePin(e.latlng.lat, e.latlng.lng);
  });
}

// alias used by search box in index.html
function reverseGeocode(lat, lon) { placePin(lat, lon); }

function placePin(lat, lng) {
  markerLayer.clearLayers();
  pickedLat = lat;
  pickedLng = lng;

  L.marker([lat, lng], { icon: getOrangeIcon() })
    .addTo(markerLayer)
    .bindPopup("<b>📍 Your location</b>")
    .openPopup();

  const disp = document.getElementById("locationDisplay");
  if (disp) { disp.textContent = "⏳ Fetching address…"; disp.className = "visible"; }

  fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=en`)
    .then(r => r.json())
    .then(geo => {
      const addr = geo.address || {};
      pickedLocality = addr.suburb || addr.neighbourhood || addr.village ||
                       addr.town  || addr.city           || addr.county  || "Unknown";
      const display = geo.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      if (disp) disp.textContent = "📍 " + display;
      document.getElementById("confirmedLocality").value = pickedLocality;
    })
    .catch(() => {
      pickedLocality = `${lat.toFixed(4)},${lng.toFixed(4)}`;
      if (disp) disp.textContent = `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      document.getElementById("confirmedLocality").value = pickedLocality;
    });
}

// ── Map location search using Nominatim ───────────────────────
let _searchTimeout = null;
function searchMapLocation() {
  const q = (document.getElementById("mapSearchInput")?.value || "").trim();
  if (!q) return;
  const resultsDiv = document.getElementById("mapSearchResults");
  if (resultsDiv) { resultsDiv.innerHTML = "<div class='map-result-item'>🔍 Searching…</div>"; resultsDiv.classList.add("open"); }
  fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q + ", Hyderabad, India")}&format=json&limit=5&accept-language=en`)
    .then(r => r.json())
    .then(results => {
      if (!resultsDiv) return;
      if (!results.length) { resultsDiv.innerHTML = "<div class='map-result-item'>No results found.</div>"; return; }
      resultsDiv.innerHTML = results.map((r, i) =>
        `<div class="map-result-item" onclick="selectSearchResult(${r.lat},${r.lon})">${r.display_name}</div>`
      ).join("");
    })
    .catch(() => { if (resultsDiv) resultsDiv.innerHTML = "<div class='map-result-item'>Search failed. Try again.</div>"; });
}
function selectSearchResult(lat, lng) {
  lat = parseFloat(lat); lng = parseFloat(lng);
  leafletMap.setView([lat, lng], 16);
  placePin(lat, lng);
  const resultsDiv = document.getElementById("mapSearchResults");
  if (resultsDiv) { resultsDiv.classList.remove("open"); resultsDiv.innerHTML = ""; }
  const inp = document.getElementById("mapSearchInput");
  if (inp) inp.value = "";
}
// Close results on outside click
document.addEventListener("click", function(e) {
  if (!e.target.closest("#mapSearchWrap")) {
    const r = document.getElementById("mapSearchResults");
    if (r) { r.classList.remove("open"); }
  }
});
// Enter key triggers search
document.addEventListener("keydown", function(e) {
  if (e.key === "Enter" && document.activeElement?.id === "mapSearchInput") {
    searchMapLocation();
  }
});

function detectMyLocation() {
  const btn = document.getElementById("gpsBtn");
  if (!navigator.geolocation) {
    alert(T[currentLang]?.no_geo || "Geolocation not supported by your browser.");
    return;
  }
  btn.disabled = true;
  btn.innerHTML = "⏳ Detecting your location…";
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude: lat, longitude: lng } = pos.coords;
      leafletMap.setView([lat, lng], 16);
      placePin(lat, lng);
      btn.disabled = false;
      btn.innerHTML = "📡 Use My GPS Location";
    },
    err => {
      alert("Could not get location: " + err.message);
      btn.disabled = false;
      btn.innerHTML = "📡 Use My GPS Location";
    },
    { enableHighAccuracy: true, timeout: 12000 }
  );
}

// ===================== SAVE CUSTOMER ADDRESS =====================
function saveAddress() {
  const house    = document.getElementById("chouse").value.trim();
  const street   = document.getElementById("cstreet").value.trim();
  const locality = pickedLocality || document.getElementById("confirmedLocality").value.trim();
  if (!locality) {
    alert("⚠️ " + (T[currentLang]?.pick_location || "Please pick your location on the map first."));
    return;
  }

  // Always save to sessionStorage first so dashboard works even if DB is unavailable
  sessionStorage.setItem("locality", locality);
  sessionStorage.setItem("lat", pickedLat || "");
  sessionStorage.setItem("lng", pickedLng || "");

  // Try to persist to DB — navigate to dashboard regardless of outcome
  fetch("api.php?action=save_customer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ house, street, locality, lat: pickedLat, lng: pickedLng })
  })
  .then(r => r.json())
  .then(data => {
    // DB save succeeded or failed — navigate either way
    window.location.href = "dashboard.html";
  })
  .catch(() => {
    // Network / PHP error — still navigate using sessionStorage data
    window.location.href = "dashboard.html";
  });
}

// ===================== XSS HELPER =====================
function escHtml(s) {
  if (!s) return "";
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

// ===================== LOAD WORKERS ON DASHBOARD =====================
function loadWorkers(category = "", locality = "") {
  const section = document.querySelector(".worker-section");
  if (!section) return;
  const t = T[currentLang];
  section.innerHTML = `<h2>${t?.loading || "Loading workers..."}</h2>`;
  let url = "api.php?action=get_workers&";
  if (locality) url += `locality=${encodeURIComponent(locality)}&`;
  if (category) url += `category=${encodeURIComponent(category)}&`;
  fetch(url)
  .then(r => r.json())
  .then(workers => {
    window._cachedWorkers = workers;
    const loc = locality || sessionStorage.getItem("locality") || "";
    const cats = t.categories || {};
    const catName = category && cats[category] ? cats[category].name : category;
    let heading = t.workerHeading || "Service Directory";
    if (loc && catName)   heading = `${catName} ${t.workerNear || "workers near"} ${loc}`;
    else if (loc)         heading = `${t.workerNear || "Workers near"} ${loc}`;
    else if (catName)     heading = catName;
    section.innerHTML = `<h2>${escHtml(heading)}</h2>`;
    if (!workers.length) {
      section.innerHTML += `<p class="no-workers">${t.noWorkers || "No workers found."}</p>`;
      return;
    }
    workers.forEach(w => {
      renderWorkerCard(section, w, t);
    });
  })
  .catch(err => {
    section.innerHTML = `<p style="color:red;">⚠️ Failed to load: ${err.message}</p>`;
  });
}

function renderWorkerCard(container, w, t) {
  const cats    = t.categories || {};
  const catData = cats[w.category] || {};
  const catName = catData.name || w.category;
  const catIcon = catData.icon || "👷";
  const avKey   = w.availability || "Available";
  const avText  = avKey === "Available" ? "Available" : avKey === "Busy" ? "Busy" : "Emergency Only";
  const avColor = avKey === "Available" ? "#2e7d32" : avKey === "Busy" ? "#f57f17" : "#c62828";
  const avBg    = avKey === "Available" ? "#e8f5e9" : avKey === "Busy" ? "#fff8e1" : "#ffebee";
  const avDot   = avKey === "Available" ? "#4caf50" : avKey === "Busy" ? "#ff9800" : "#f44336";
  const lbs     = t.labels || {};

  // Build full address from house + street + area
  const addrParts = [w.house, w.street, w.area].filter(Boolean);
  const fullAddress = addrParts.join(", ");

  const langTags = (w.languages || "").split(",").filter(Boolean).map(l =>
    `<span class="wc-lang-tag">${escHtml(l.trim())}</span>`
  ).join("");

  // Photo: use uploaded photo path or fallback to a category-based placeholder SVG avatar
  const photoHtml = w.photo
    ? `<img src="${escHtml(w.photo)}" alt="${escHtml(w.name)}" class="wc-photo" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
       <div class="wc-photo-fallback" style="display:none;">${catIcon}</div>`
    : `<div class="wc-photo-fallback">${catIcon}</div>`;

  const card = document.createElement('div');
  card.className = 'worker-card';
  card.innerHTML = `
    <div class="wc-top">
      <div class="wc-photo-wrap">
        ${photoHtml}
      </div>
      <div class="wc-info">
        <div class="wc-name-row">
          <span class="wc-name">${escHtml(w.name)}</span>
          <svg class="wc-verified-icon" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="10" cy="10" r="10" fill="#1565c0"/>
            <path d="M5.5 10.5l3 3 6-6" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <span class="wc-category">${catIcon} ${catName}${w.cookType ? ' · ' + escHtml(w.cookType) : ''}</span>
        <div class="wc-location">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ff7a00" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span>${escHtml(fullAddress)}</span>
        </div>
        <div class="wc-meta-row">
          <span class="wc-exp">⭐ ${escHtml(String(w.experience))} ${t.years || "yrs"} exp.</span>
          ${langTags ? `<span class="wc-lang-wrap">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#888" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M5 8l6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>
            ${langTags}
          </span>` : ''}
        </div>
      </div>
      <div class="nn-avail-wrap" style="position:absolute;top:10px;right:14px;display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
        <span class="wc-avail-badge" id="nn-badge-${escHtml(w.phone)}" style="background:${avBg};color:${avColor};position:static;">
          <span class="wc-avail-dot" style="background:${avDot};"></span>${avText}
        </span>
        ${(sessionStorage.getItem("user_role")==="worker" && sessionStorage.getItem("worker_phone")===w.phone) ? `
        <button onclick="toggleAvailPopover(event,'${escHtml(w.phone)}')"
          style="font-size:10px;font-weight:700;color:#ff7a00;background:#fff3e6;border:1.5px solid #ffd0a0;border-radius:10px;padding:2px 9px;cursor:pointer;">
          ✏️ Edit
        </button>
        <div class="nn-avail-pop" id="nn-pop-${escHtml(w.phone)}" style="display:none;position:absolute;top:62px;right:0;background:#fff;border:1.5px solid #e0e0e0;border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,0.13);padding:14px;z-index:200;width:200px;">
          <p style="font-size:10px;font-weight:700;color:#888;margin:0 0 8px;">Update your status:</p>
          <button class="nn-pop-opt ${avKey==="Available"?"nn-sel-av":""}" onclick="popSelectOpt(this,'${escHtml(w.phone)}','Available')" style="width:100%;padding:8px 10px;margin-bottom:6px;border-radius:9px;border:1.5px solid #e8e8e8;background:#fafafa;cursor:pointer;font-weight:700;font-size:12px;text-align:left;">🟢 Available</button>
          <button class="nn-pop-opt ${avKey==="Busy"?"nn-sel-bu":""}" onclick="popSelectOpt(this,'${escHtml(w.phone)}','Busy')" style="width:100%;padding:8px 10px;margin-bottom:6px;border-radius:9px;border:1.5px solid #e8e8e8;background:#fafafa;cursor:pointer;font-weight:700;font-size:12px;text-align:left;">🟡 Busy</button>
          <button class="nn-pop-opt ${avKey==="Emergency Only"?"nn-sel-em":""}" onclick="popSelectOpt(this,'${escHtml(w.phone)}','Emergency Only')" style="width:100%;padding:8px 10px;margin-bottom:6px;border-radius:9px;border:1.5px solid #e8e8e8;background:#fafafa;cursor:pointer;font-weight:700;font-size:12px;text-align:left;">🔴 Emergency Only</button>
          <button class="nn-pop-opt ${avKey==="Offline"?"nn-sel-of":""}" onclick="popSelectOpt(this,'${escHtml(w.phone)}','Offline')" style="width:100%;padding:8px 10px;margin-bottom:10px;border-radius:9px;border:1.5px solid #e8e8e8;background:#fafafa;cursor:pointer;font-weight:700;font-size:12px;text-align:left;">⚫ Offline</button>
          <button id="nn-pop-sav-${escHtml(w.phone)}" onclick="popSaveAvail('${escHtml(w.phone)}')" style="width:100%;padding:8px;background:#ff7a00;color:#fff;border:none;border-radius:9px;font-size:12px;font-weight:800;cursor:pointer;">💾 Save</button>
          <div id="nn-pop-fb-${escHtml(w.phone)}" style="font-size:10px;text-align:center;margin-top:6px;font-weight:600;min-height:14px;"></div>
        </div>` : ""}
      </div>
    </div>
    <div class="wc-bottom">
      <div class="wc-phone-wrap">
        <svg class="wc-phone-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.41 2 2 0 0 1 3.6 1.25h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.18 6.18l1.22-.96a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" stroke="#ff7a00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span class="wc-phone-number">${escHtml(w.phone)}</span>
      </div>
      <a href="tel:${escHtml(w.phone)}" class="wc-call-btn">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.41 2 2 0 0 1 3.6 1.25h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.18 6.18l1.22-.96a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
        ${t.callNow || "Call Now"}
      </a>
    </div>
    <div class="wc-verified-strip">
      <svg width="13" height="13" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="10" fill="#e8f5e9"/><path d="M5.5 10.5l3 3 6-6" stroke="#2e7d32" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      Aadhaar Verified
    </div>`;
  container.appendChild(card);
}

// ===================== DASHBOARD SEARCH =====================
document.getElementById("searchBtn")?.addEventListener("click", function () {
  const category = document.getElementById("searchCategory")?.value || "";
  const locality = sessionStorage.getItem("locality") || "";
  loadWorkers(category, locality);
});

// Category pills click
document.querySelectorAll(".category-item").forEach(item => {
  item.addEventListener("click", function () {
    document.querySelectorAll(".category-item").forEach(i => i.classList.remove("active"));
    this.classList.add("active");
    const raw = this.textContent.trim();
    const category = raw.replace(/^\S+\s*/, "");
    const locality = sessionStorage.getItem("locality") || "";
    loadWorkers(category, locality);
  });
});

// ===================== FULL TRANSLATIONS =====================
const T = {
  en: {
    navbarTitle: "NeighborNet",
    searchHeading: "Find Trusted Local Service Providers",
    categoryHeading: "Browse by Category",
    workerHeading: "Service Directory",
    footerText: "© 2026 NeighborNet | Smart Local Service Platform",
    formTitle: "👷 Worker Registration Form",
    nameLabel: "Full Name", phoneLabel: "Phone Number",
    genderLabel: "Gender", professionLabel: "Profession",
    languagesLabel: "Languages Known", addressLabel: "Address",
    experienceLabel: "Experience (Years)", availabilityLabel: "Availability Status",
    photoLabel: "Profile Photo", title: "Welcome to NeighborNet",
    subtitle: "How would you like to use this platform?",
    customerCardTitle: "I need a service", workerCardTitle: "I am a worker",
    registerButton: "Register Worker",
    registering: "Registering...",
    reg_success: "Worker Registered Successfully! ID: ",
    alert_fill: "Please fill in Name, Phone, Profession and Area.",
    no_geo: "Geolocation not supported by your browser.",
    detecting: "Detecting...",
    use_location: "Use My Location",
    pick_location: "Please pick your location on the map first.",
    loading: "🔄 Loading workers...",
    noWorkers: "No workers found. Try a different category or area.",
    callNow: "Call Now",
    workerNear: "Workers near",
    years: "yrs",
    status: { Available: "✅ Available", Busy: "⏳ Busy", "Emergency Only": "🔴 Emergency Only" },
    labels: { profession: "Profession", location: "Location", experience: "Experience", languages: "Languages" },
    categories: {
      "Electrician":     { name: "Electrician",    icon: "⚡" },
      "Plumber":         { name: "Plumber",         icon: "🔧" },
      "Carpenter":       { name: "Carpenter",       icon: "🪚" },
      "Sanitation Staff":{ name: "Sanitation",      icon: "🧹" },
      "Cook":            { name: "Cook",            icon: "🍳" },
      "Domestic Worker": { name: "Domestic Worker", icon: "🏠" },
      "Painter":         { name: "Painter",         icon: "🎨" },
      "Mason":           { name: "Mason",           icon: "🧱" }
    }
  },
  hi: {
    navbarTitle: "🏡 नेबर नेट - आपकी स्थानीय मदद, बस एक क्लिक दूर",
    searchHeading: "विश्वसनीय स्थानीय सेवा प्रदाता खोजें",
    categoryHeading: "श्रेणी अनुसार ब्राउज़ करें",
    workerHeading: "सेवा निर्देशिका",
    footerText: "© 2026 नेबर नेट | स्मार्ट स्थानीय सेवा प्लेटफ़ॉर्म",
    formTitle: "👷 कार्यकर्ता पंजीकरण फॉर्म",
    nameLabel: "पूरा नाम", phoneLabel: "फ़ोन नंबर",
    genderLabel: "लिंग", professionLabel: "पेशा",
    languagesLabel: "ज्ञात भाषाएँ", addressLabel: "पता",
    experienceLabel: "अनुभव (वर्षों में)", availabilityLabel: "उपलब्धता स्थिति",
    photoLabel: "प्रोफ़ाइल फोटो", title: "नेबर नेट में आपका स्वागत है",
    subtitle: "आप इस प्लेटफ़ॉर्म का उपयोग कैसे करना चाहेंगे?",
    customerCardTitle: "मुझे सेवा चाहिए", workerCardTitle: "मैं एक कार्यकर्ता हूँ",
    registerButton: "कार्यकर्ता पंजीकृत करें",
    registering: "पंजीकरण हो रहा है...",
    reg_success: "कार्यकर्ता सफलतापूर्वक पंजीकृत! ID: ",
    alert_fill: "कृपया नाम, फ़ोन, पेशा और क्षेत्र भरें।",
    no_geo: "आपके ब्राउज़र में जियोलोकेशन समर्थित नहीं है।",
    detecting: "पहचान हो रही है...",
    use_location: "मेरा स्थान उपयोग करें",
    pick_location: "कृपया पहले मानचित्र पर अपना स्थान चुनें।",
    loading: "🔄 कार्यकर्ता लोड हो रहे हैं...",
    noWorkers: "कोई कार्यकर्ता नहीं मिला। कोई अन्य श्रेणी या क्षेत्र आज़माएं।",
    callNow: "अभी कॉल करें",
    workerNear: "के पास कार्यकर्ता",
    years: "वर्ष",
    status: { Available: "✅ उपलब्ध", Busy: "⏳ व्यस्त", "Emergency Only": "🔴 केवल आपातकाल" },
    labels: { profession: "पेशा", location: "स्थान", experience: "अनुभव", languages: "भाषाएं" },
    categories: {
      "Electrician":     { name: "इलेक्ट्रीशियन",   icon: "⚡" },
      "Plumber":         { name: "प्लंबर",            icon: "🔧" },
      "Carpenter":       { name: "बढ़ई",              icon: "🪚" },
      "Sanitation Staff":{ name: "सफाई कर्मी",       icon: "🧹" },
      "Cook":            { name: "रसोइया",            icon: "🍳" },
      "Domestic Worker": { name: "घरेलू कर्मचारी",   icon: "🏠" },
      "Painter":         { name: "पेंटर",             icon: "🎨" },
      "Mason":           { name: "राजमिस्त्री",      icon: "🧱" }
    }
  },
  te: {
    navbarTitle: "🏡 నెబర్ నెట్ - మీ స్థానిక సహాయం, ఒక క్లిక్ దూరంలో",
    searchHeading: "నమ్మకమైన స్థానిక సేవా ప్రదాతలను కనుగొనండి",
    categoryHeading: "వర్గం ద్వారా బ్రౌజ్ చేయండి",
    workerHeading: "సేవా డైరెక్టరీ",
    footerText: "© 2026 నెబర్ నెట్ | స్మార్ట్ స్థానిక సేవా ప్లాట్‌ఫారమ్",
    formTitle: "👷 కార్మికుల నమోదు ఫారం",
    nameLabel: "పూర్తి పేరు", phoneLabel: "ఫోన్ నంబర్",
    genderLabel: "లింగం", professionLabel: "వృత్తి",
    languagesLabel: "తెలుసుకున్న భాషలు", addressLabel: "చిరునామా",
    experienceLabel: "అనుభవం (సంవత్సరాలు)", availabilityLabel: "అందుబాటు స్థితి",
    photoLabel: "ప్రొఫైల్ ఫోటో", title: "నెబర్ నెట్‌కు స్వాగతం",
    subtitle: "మీరు ఈ ప్లాట్‌ఫారమ్‌ను ఎలా ఉపయోగించాలనుకుంటున్నారు?",
    customerCardTitle: "నాకు సేవ కావాలి", workerCardTitle: "నేను ఒక కార్మికుడిని",
    registerButton: "కార్మికుడిని నమోదు చేయండి",
    registering: "నమోదు అవుతోంది...",
    reg_success: "కార్మికుడు విజయవంతంగా నమోదయ్యారు! ID: ",
    alert_fill: "దయచేసి పేరు, ఫోన్, వృత్తి మరియు ప్రాంతం నమోదు చేయండి.",
    no_geo: "మీ బ్రౌజర్ జియోలొకేషన్‌కు మద్దతు ఇవ్వడం లేదు.",
    detecting: "గుర్తిస్తోంది...",
    use_location: "నా స్థానాన్ని ఉపయోగించు",
    pick_location: "దయచేసి ముందు మ్యాప్‌లో మీ స్థానాన్ని ఎంచుకోండి.",
    loading: "🔄 కార్మికులు లోడ్ అవుతున్నారు...",
    noWorkers: "కార్మికులు కనుగొనబడలేదు. వేరే వర్గం లేదా ప్రాంతం ప్రయత్నించండి.",
    callNow: "ఇప్పుడు కాల్ చేయండి",
    workerNear: "దగ్గర కార్మికులు",
    years: "సంవత్సరాలు",
    status: { Available: "✅ అందుబాటులో", Busy: "⏳ బిజీ", "Emergency Only": "🔴 అత్యవసర మాత్రమే" },
    labels: { profession: "వృత్తి", location: "స్థానం", experience: "అనుభవం", languages: "భాషలు" },
    categories: {
      "Electrician":     { name: "ఎలక్ట్రీషియన్",        icon: "⚡" },
      "Plumber":         { name: "ప్లంబర్",               icon: "🔧" },
      "Carpenter":       { name: "వడ్రంగి",               icon: "🪚" },
      "Sanitation Staff":{ name: "పారిశుద్ధ్య కార్మికుడు",icon: "🧹" },
      "Cook":            { name: "వంటవాడు",               icon: "🍳" },
      "Domestic Worker": { name: "గృహ కార్మికుడు",        icon: "🏠" },
      "Painter":         { name: "పెయింటర్",              icon: "🎨" },
      "Mason":           { name: "మేస్త్రీ",              icon: "🧱" }
    }
  },
  ur: {
    navbarTitle: "🏡 نیبر نیٹ - آپ کی مقامی مدد، صرف ایک کلک دور",
    searchHeading: "قابل اعتماد مقامی سروس فراہم کنندگان تلاش کریں",
    categoryHeading: "زمرہ کے لحاظ سے براؤز کریں",
    workerHeading: "سروس ڈائریکٹری",
    footerText: "© 2026 نیبر نیٹ | اسمارٹ مقامی سروس پلیٹ فارم",
    formTitle: "👷 کارکن رجسٹریشن فارم",
    nameLabel: "پورا نام", phoneLabel: "فون نمبر",
    genderLabel: "جنس", professionLabel: "پیشہ",
    languagesLabel: "زبانیں", addressLabel: "پتہ",
    experienceLabel: "تجربہ (سالوں میں)", availabilityLabel: "دستیابی کی حیثیت",
    photoLabel: "پروفائل تصویر", title: "نیبر نیٹ میں خوش آمدید",
    subtitle: "آپ اس پلیٹ فارم کو کیسے استعمال کرنا چاہیں گے؟",
    customerCardTitle: "مجھے سروس چاہیے", workerCardTitle: "میں ایک کارکن ہوں",
    registerButton: "کارکن کو رجسٹر کریں",
    registering: "رجسٹریشن ہو رہی ہے...",
    reg_success: "کارکن کامیابی سے رجسٹر ہو گئے! ID: ",
    alert_fill: "براہ کرم نام، فون، پیشہ اور علاقہ بھریں۔",
    no_geo: "آپ کا براؤزر جیولوکیشن کو سپورٹ نہیں کرتا۔",
    detecting: "پتہ لگایا جا رہا ہے...",
    use_location: "میرا مقام استعمال کریں",
    pick_location: "براہ کرم پہلے نقشے پر اپنا مقام منتخب کریں۔",
    loading: "🔄 کارکنان لوڈ ہو رہے ہیں...",
    noWorkers: "کوئی کارکن نہیں ملا۔ کوئی اور زمرہ یا علاقہ آزمائیں۔",
    callNow: "ابھی کال کریں",
    workerNear: "کے قریب کارکنان",
    years: "سال",
    status: { Available: "✅ دستیاب", Busy: "⏳ مصروف", "Emergency Only": "🔴 صرف ہنگامی" },
    labels: { profession: "پیشہ", location: "مقام", experience: "تجربہ", languages: "زبانیں" },
    categories: {
      "Electrician":     { name: "الیکٹریشن",    icon: "⚡" },
      "Plumber":         { name: "پلمبر",          icon: "🔧" },
      "Carpenter":       { name: "بڑھئی",          icon: "🪚" },
      "Sanitation Staff":{ name: "صفائی کارکن",   icon: "🧹" },
      "Cook":            { name: "باورچی",          icon: "🍳" },
      "Domestic Worker": { name: "گھریلو کارکن",   icon: "🏠" },
      "Painter":         { name: "پینٹر",           icon: "🎨" },
      "Mason":           { name: "مستری",           icon: "🧱" }
    }
  }
};

let currentLang = localStorage.getItem("preferredLang") || "en";

// ===================== APPLY TRANSLATIONS =====================
function applyTranslations(langKey) {
  currentLang = langKey;
  const t = T[langKey];
  if (!t) return;

  // RTL support for Urdu
  document.documentElement.dir = langKey === "ur" ? "rtl" : "ltr";
  document.documentElement.lang = langKey;

  for (let key in t) {
    if (key === "categories" || key === "status" || key === "labels") continue;
    const el = document.getElementById(key);
    if (el) {
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") el.placeholder = t[key];
      else el.textContent = t[key];
    }
  }

  // Re-render workers in new language if cached
  if (window._cachedWorkers && document.querySelector(".worker-section")) {
    const section = document.querySelector(".worker-section");
    const locality = sessionStorage.getItem("locality") || "";
    const category = document.getElementById("searchCategory")?.value || "";
    const cats = t.categories || {};
    const catName = category && cats[category] ? cats[category].name : category;
    let heading = t.workerHeading || "Service Directory";
    if (locality && catName)   heading = `${catName} ${t.workerNear} ${locality}`;
    else if (locality)         heading = `${t.workerNear} ${locality}`;
    else if (catName)          heading = catName;
    section.innerHTML = `<h2>${escHtml(heading)}</h2>`;
    if (!window._cachedWorkers.length) {
      section.innerHTML += `<p class="no-workers">${t.noWorkers}</p>`;
    } else {
      window._cachedWorkers.forEach(w => renderWorkerCard(section, w, t));
    }
  }
}

document.getElementById("langSelect")?.addEventListener("change", function () {
  localStorage.setItem("preferredLang", this.value);
  applyTranslations(this.value);
});

// ===================== ON PAGE LOAD =====================
window.onload = async function () {
  const savedLang = localStorage.getItem("preferredLang") || "en";
  const langDD = document.getElementById("langSelect");
  if (langDD) langDD.value = savedLang;
  currentLang = savedLang;
  applyTranslations(savedLang);

  const loc = sessionStorage.getItem("locality");
  const el  = document.getElementById("savedLocationInfo");
  if (loc && el) el.textContent = "📍 Your area: " + loc;

  // Fetch worker_phone BEFORE rendering cards so Edit button shows immediately
  const role = sessionStorage.getItem("user_role") || "";
  if (role === "worker") {
    try {
      const r = await fetch("api.php?action=my_profile");
      const d = await r.json();
      if (d.success && d.worker && d.worker.phone) {
        sessionStorage.setItem("worker_phone", d.worker.phone);
      }
    } catch(e) {}
  }

  if (document.querySelector(".worker-section")) {
    const savedLocality = sessionStorage.getItem("locality") || "";
    loadWorkers("", savedLocality);
  }
  if (document.getElementById("mapContainer")) {
    initMap();
    // Extra invalidateSize in case the modal was hidden on load
    setTimeout(() => { if (leafletMap) leafletMap.invalidateSize(); }, 400);
  }
};

// ===================== AVAILABILITY EDIT (inline card) =====================
const _popSel = {};

function toggleAvailPopover(e, phone) {
  e.stopPropagation();
  const pop = document.getElementById("nn-pop-" + phone);
  if (!pop) return;
  const open = pop.style.display !== "none";
  document.querySelectorAll(".nn-avail-pop").forEach(p => p.style.display = "none");
  pop.style.display = open ? "none" : "block";
}

function popSelectOpt(btn, phone, val) {
  _popSel[phone] = val;
  const pop = document.getElementById("nn-pop-" + phone);
  if (!pop) return;
  pop.querySelectorAll(".nn-pop-opt").forEach(b => b.className = "nn-pop-opt");
  const cls = { Available: "nn-pop-opt nn-sel-av", Busy: "nn-pop-opt nn-sel-bu", "Emergency Only": "nn-pop-opt nn-sel-em", Offline: "nn-pop-opt nn-sel-of" };
  btn.className = cls[val] || "nn-pop-opt";
}

async function popSaveAvail(phone) {
  const val = _popSel[phone];
  if (!val) return;
  const fb  = document.getElementById("nn-pop-fb-" + phone);
  const sav = document.getElementById("nn-pop-sav-" + phone);
  if (sav) { sav.textContent = "⏳ Saving…"; sav.disabled = true; }
  try {
    const res  = await fetch("api.php?action=update_worker", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ availability: val })
    });
    const data = await res.json();
    if (data.success) {
      // Update the badge live on the card
      const badge = document.getElementById("nn-badge-" + phone);
      if (badge) {
        const avColor = val === "Available" ? "#2e7d32" : val === "Busy" ? "#f57f17" : val === "Offline" ? "#616161" : "#c62828";
        const avBg    = val === "Available" ? "#e8f5e9" : val === "Busy" ? "#fff8e1" : val === "Offline" ? "#f5f5f5" : "#ffebee";
        const avDot   = val === "Available" ? "#4caf50" : val === "Busy" ? "#ff9800" : val === "Offline" ? "#757575" : "#f44336";
        const dot     = badge.querySelector(".wc-avail-dot");
        if (dot) dot.style.background = avDot;
        badge.style.background = avBg;
        badge.style.color = avColor;
        // update text node (last child)
        const nodes = [...badge.childNodes];
        const textNode = nodes.find(n => n.nodeType === 3 && n.textContent.trim());
        if (textNode) textNode.textContent = val;
      }
      // Cache in sessionStorage
      try {
        const c = JSON.parse(sessionStorage.getItem("registeredWorker") || "{}");
        c.availability = val; sessionStorage.setItem("registeredWorker", JSON.stringify(c));
      } catch(e){}
      if (fb) { fb.style.color = "#2e7d32"; fb.textContent = "✅ Saved!"; }
      setTimeout(() => {
        const pop = document.getElementById("nn-pop-" + phone);
        if (pop) pop.style.display = "none";
        if (fb) fb.textContent = "";
      }, 1000);
    } else {
      if (fb) { fb.style.color = "#c62828"; fb.textContent = "❌ " + (data.message || "Error"); }
    }
  } catch(e) {
    if (fb) { fb.style.color = "#c62828"; fb.textContent = "❌ Network error"; }
  }
  if (sav) { sav.textContent = "💾 Save"; sav.disabled = false; }
}

// Close popover on outside click
document.addEventListener("click", function(e) {
  if (!e.target.closest(".nn-avail-wrap")) {
    document.querySelectorAll(".nn-avail-pop").forEach(p => p.style.display = "none");
  }
});
