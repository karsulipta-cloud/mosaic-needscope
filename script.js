const API = 'https://mosaicfellowship.in/api/data/npd/reviews';
const COLORS = ['#c9a84c','#e8624a','#2d7d6e','#5c4b8a','#3a7bd5','#d95f8a','#8e7b3f','#2b8cbf','#a05c2a','#6b9e3a','#9b4f8e','#3b7a57','#c4563a','#4a6fa5','#7a5c3e'];

const NEED_LABELS = {
  personalization_demand: 'Personalization',
  allergen_labeling: 'Allergen Labeling',
  result_tracking: 'Result Tracking',
  skin_type_mismatch: 'Skin Type Match',
  ingredient_transparency: 'Ingredient Transparency',
  combination_guidance: 'Combination Guidance',
  packaging_sustainability: 'Eco Packaging',
  side_effect_concern: 'Side Effect Concerns',
  efficacy_timeline: 'Efficacy Timeline',
  price_value_mismatch: 'Price-Value Gap',
  vegan_certification: 'Vegan/Cruelty-Free',
  travel_size_demand: 'Travel-Size Format',
  subscription_flexibility: 'Subscription Flexibility',
  fragrance_sensitivity: 'Fragrance-Free Option',
  dosage_confusion: 'Dosage Clarity',
};

const NEED_TAGLINES = {
  personalization_demand: 'One-size fits none — customers crave tailored solutions',
  allergen_labeling: 'Undisclosed allergens erode trust and repeat purchase',
  result_tracking: 'No visible progress = no loyalty',
  skin_type_mismatch: 'Wrong formulation causes harm and churn',
  ingredient_transparency: 'Customers demand full-label honesty',
  combination_guidance: 'Confusion about stacking products kills basket size',
  packaging_sustainability: 'Plastic guilt drives category switching',
  side_effect_concern: 'Undisclosed reactions destroy brand credibility',
  efficacy_timeline: 'Unrealistic expectations breed bad reviews',
  price_value_mismatch: 'Perceived overpricing triggers defection',
  vegan_certification: 'Ethical credentials now table stakes',
  travel_size_demand: 'Missing portable formats = lost occasion',
  subscription_flexibility: 'Lock-in models alienate modern consumers',
  fragrance_sensitivity: 'Artificial scent is a significant barrier',
  dosage_confusion: 'Unclear usage instructions reduce compliance',
};

let weights = { w1: 10, w2: 0.8, w3: 15 };
let filterNeed = 'ALL';
let reviewPage = 1;
const PAGE_SIZE = 20;
let allReviews = [];
let analysisData = {};

function onWeightChange() {
  weights.w1 = parseFloat(document.getElementById('w1').value);
  weights.w2 = parseFloat(document.getElementById('w2').value);
  weights.w3 = parseFloat(document.getElementById('w3').value);
  document.getElementById('w1Val').textContent = weights.w1;
  document.getElementById('w2Val').textContent = weights.w2.toFixed(1);
  document.getElementById('w3Val').textContent = weights.w3;
  rerank();
}

function resetWeights() {
  weights = { w1: 10, w2: 0.8, w3: 15 };
  document.getElementById('w1').value = 10;
  document.getElementById('w2').value = 0.8;
  document.getElementById('w3').value = 15;
  document.getElementById('w1Val').textContent = '10';
  document.getElementById('w2Val').textContent = '0.8';
  document.getElementById('w3Val').textContent = '15';
  rerank();
}

function rerank() {
  analysisData.ranked.forEach(n => {
    n.opportunityScore = Math.round(
      (n.count * weights.w1) +
      (n.avgVotes * weights.w2) +
      ((5 - n.avgRating) * weights.w3)
    );
  });
  analysisData.ranked.sort((a, b) => b.opportunityScore - a.opportunityScore);
  renderOpps();
  const topCard = document.querySelector('.kpi-value.gold');
  if (topCard) topCard.textContent = analysisData.ranked[0].opportunityScore.toLocaleString();
}

async function fetchAll() {
  const firstRes = await fetch(`${API}?page=1&limit=100`);
  const firstData = await firstRes.json();
  const totalPages = firstData.pagination.total_pages;
  allReviews = [...firstData.data];
  setLoaderStatus(`Fetching ${totalPages} pages of reviews…`, 5);
  const batchSize = 10;
  const remainingPages = [];
  for (let p = 2; p <= totalPages; p++) remainingPages.push(p);
  for (let i = 0; i < remainingPages.length; i += batchSize) {
    const batch = remainingPages.slice(i, i + batchSize);
    const promises = batch.map(p => fetch(`${API}?page=${p}&limit=100`).then(r => r.json()));
    const results = await Promise.all(promises);
    results.forEach(r => allReviews.push(...r.data));
    const pct = Math.round(((i + batchSize) / remainingPages.length) * 90) + 5;
    setLoaderStatus(`Loaded ${allReviews.length.toLocaleString()} reviews…`, Math.min(pct, 95));
  }
  setLoaderStatus('Running analysis…', 95);
}

function setLoaderStatus(msg, pct) {
  document.getElementById('loaderStatus').textContent = msg;
  document.getElementById('loaderBar').style.width = pct + '%';
}

function analyse() {
  const needStats = {};
  const brandStats = {};
  const brandNeedMatrix = {};
  allReviews.forEach(r => {
    let needs = [];
    try { needs = JSON.parse(r.detected_unmet_needs || '[]'); } catch(e) {}
    const brand = r.competitor_brand;
    if (!brandStats[brand]) brandStats[brand] = { reviews: 0, totalRating: 0, totalVotes: 0, needs: {} };
    brandStats[brand].reviews++;
    brandStats[brand].totalRating += r.rating;
    brandStats[brand].totalVotes += r.helpful_votes;
    if (!brandNeedMatrix[brand]) brandNeedMatrix[brand] = {};
    needs.forEach(n => {
      if (!needStats[n]) needStats[n] = { count: 0, ratings: [], votes: [], brands: new Set() };
      needStats[n].count++;
      needStats[n].ratings.push(r.rating);
      needStats[n].votes.push(r.helpful_votes);
      needStats[n].brands.add(brand);
      brandStats[brand].needs[n] = (brandStats[brand].needs[n] || 0) + 1;
      brandNeedMatrix[brand][n] = (brandNeedMatrix[brand][n] || 0) + 1;
    });
  });
  const ranked = Object.entries(needStats).map(([need, s]) => {
    const avgRating = s.ratings.reduce((a, b) => a + b, 0) / s.ratings.length;
    const avgVotes = s.votes.reduce((a, b) => a + b, 0) / s.votes.length;
    return {
      need,
      label: NEED_LABELS[need] || need,
      tagline: NEED_TAGLINES[need] || '',
      count: s.count,
      avgRating: Math.round(avgRating * 100) / 100,
      avgVotes: Math.round(avgVotes * 10) / 10,
      opportunityScore: Math.round((s.count * 10) + (avgVotes * 0.8) + ((5 - avgRating) * 15)),
      brands: [...s.brands],
    };
  }).sort((a, b) => b.opportunityScore - a.opportunityScore);
  const brandExposure = Object.entries(brandStats).map(([brand, s]) => ({
    brand,
    reviews: s.reviews,
    avgRating: Math.round(s.totalRating / s.reviews * 100) / 100,
    needMentions: Object.values(s.needs).reduce((a, b) => a + b, 0),
  })).sort((a, b) => b.needMentions - a.needMentions);
  const categories = {};
  allReviews.forEach(r => {
    const cat = r.competitor_category;
    if (!categories[cat]) categories[cat] = 0;
    categories[cat]++;
  });
  analysisData = { ranked, brandStats, brandNeedMatrix, brandExposure, categories };
}

function render() {
  renderKPIs();
  renderRecommendation();
  renderOpps();
  renderBrandBar();
  renderDonut();
  renderHeatmap();
  renderFilters();
  renderReviews();
  document.getElementById('navMeta').textContent = `${allReviews.length.toLocaleString()} reviews · ${Object.keys(analysisData.brandStats).length} brands`;
}

function renderKPIs() {
  const { ranked, brandExposure } = analysisData;
  const totalWithNeed = allReviews.filter(r => {
    try { return JSON.parse(r.detected_unmet_needs || '[]').length > 0; } catch(e) { return false; }
  }).length;
  const topOpp = ranked[0];
  const avgRating = (allReviews.reduce((a, r) => a + r.rating, 0) / allReviews.length).toFixed(2);
  const kpis = [
    { label: 'Total Reviews', value: allReviews.length.toLocaleString(), sub: 'across 15 brands', cls: '' },
    { label: 'Reviews w/ Unmet Needs', value: totalWithNeed.toLocaleString(), sub: `${Math.round(totalWithNeed/allReviews.length*100)}% of total`, cls: 'coral' },
    { label: 'Need Categories', value: ranked.length, sub: 'distinct gap types', cls: 'teal' },
    { label: 'Top Opportunity Score', value: topOpp.opportunityScore.toLocaleString(), sub: topOpp.label, cls: 'gold' },
    { label: 'Avg Competitor Rating', value: avgRating, sub: 'out of 5.0 stars', cls: '' },
    { label: 'Most Exposed Brand', value: brandExposure[0].brand, sub: `${brandExposure[0].needMentions} need mentions`, cls: '' },
  ];
  document.getElementById('kpiStrip').innerHTML = kpis.map(k => `<div class="kpi-card"><div class="kpi-label">${k.label}</div><div class="kpi-value ${k.cls}">${k.value}</div><div class="kpi-sub">${k.sub}</div></div>`).join('');
}

function renderRecommendation() {
  const top = analysisData.ranked[0];
  const top2 = analysisData.ranked[1];
  const top3 = analysisData.ranked[2];
  document.getElementById('recCard').innerHTML = `<div class="rec-card"><div><div class="rec-eyebrow">Priority #1 Product Launch</div><div class="rec-product">Personalised Skin-Type<br>Formulation System</div><div class="rec-why">The data converges on a single, clear signal: Indian D2C consumers are frustrated by generic formulations that ignore their individual skin type, ingredient preferences, and wellness goals. Three of the top five ranked needs — <strong style="color:var(--gold2)">${top.label}</strong>, <strong style="color:var(--gold2)">${top2.label}</strong>, and <strong style="color:var(--gold2)">${top3.label}</strong> — all point to the same root problem: products built for a demographic, not a person.</div><ul class="rec-bullets"><li>Launch a skin-type quiz at onboarding; serve SKU variants with transparent full-ingredient disclosure</li><li>Embed a 90-day progress journal with photo + metric tracking</li><li>Fragrance-free and vegan-certified baseline</li><li>Travel-size starter kits at ₹299</li><li>In-app combination guidance</li></ul></div><div class="rec-metrics"><div class="rec-metric-item"><div class="rec-metric-label">Opportunity Score</div><div class="rec-metric-value">${top.opportunityScore.toLocaleString()}</div><div class="rec-metric-sub">${top.label}</div></div><div class="rec-metric-item"><div class="rec-metric-label">Avg. Rating</div><div class="rec-metric-value">${top.avgRating}★</div></div></div></div>`;
}

function renderOpps() {
  const maxScore = analysisData.ranked[0].opportunityScore;
  const colors = ['#c9a84c','#e8624a','#2d7d6e','#5c4b8a','#3a7bd5'];
  document.getElementById('oppsGrid').innerHTML = analysisData.ranked.map((n, i) => {
    const barPct = Math.round((n.opportunityScore / maxScore) * 100);
    return `<div class="opp-card ${i < 5 ? 'rank-'+(i+1) : 'rank-other'}"><div class="opp-rank">${String(i+1).padStart(2,'0')}</div><div class="opp-need">${n.label}</div><div class="opp-tagline">${n.tagline}</div><div class="opp-score-row"><div class="opp-score">${n.opportunityScore.toLocaleString()}</div><div class="score-label">Opportunity Score</div></div><div class="opp-bar-wrap"><div class="opp-bar" style="width:${barPct}%;background:${colors[i % colors.length] || '#6b6b7b'}"></div></div><div class="opp-stats"><div class="stat-item"><div class="stat-v">${n.count}</div><div class="stat-l">Mentions</div></div><div class="stat-item"><div class="stat-v">${n.avgRating}★</div><div class="stat-l">Avg Rating</div></div></div></div>`;
  }).join('');
}

function renderBrandBar() {
  const { brandExposure } = analysisData;
  const max = brandExposure[0].needMentions;
  document.getElementById('brandBarChart').innerHTML = brandExposure.slice(0, 10).map((b, i) => `<div class="bar-row"><div class="bar-label">${b.brand}</div><div class="bar-track"><div class="bar-fill" style="width:${Math.round(b.needMentions/max*100)}%;background:${COLORS[i%COLORS.length]}"><span class="bar-val">${b.needMentions}</span></div></div></div>`).join('');
}

function renderDonut() {
  const { categories } = analysisData;
  const entries = Object.entries(categories).sort((a,b)=>b[1]-a[1]);
  const total = entries.reduce((s,[,v])=>s+v,0);
  const cx = 80, cy = 80, r = 60, ir = 38;
  let angle = -Math.PI / 2;
  let paths = '';
  entries.forEach(([cat, count], i) => {
    const slice = (count / total) * 2 * Math.PI;
    const x1 = cx + r * Math.cos(angle), y1 = cy + r * Math.sin(angle);
    const x2 = cx + r * Math.cos(angle + slice), y2 = cy + r * Math.sin(angle + slice);
    const ix1 = cx + ir * Math.cos(angle), iy1 = cy + ir * Math.sin(angle);
    const ix2 = cx + ir * Math.cos(angle + slice), iy2 = cy + ir * Math.sin(angle + slice);
    const large = slice > Math.PI ? 1 : 0;
    paths += `<path d="M${ix1},${iy1} L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} L${ix2},${iy2} A${ir},${ir} 0 ${large} 0 ${ix1},${iy1} Z" fill="${COLORS[i%COLORS.length]}" opacity="0.88"/>`;
    angle += slice;
  });
  document.getElementById('donutSvg').innerHTML = paths + `<text x="${cx}" y="${cy+5}" text-anchor="middle" font-family="DM Serif Display,serif" font-size="16" fill="#0a0a0f">${entries.length}</text>`;
  document.getElementById('donutLegend').innerHTML = entries.map(([cat, count], i) => `<div class="legend-item"><div class="legend-dot" style="background:${COLORS[i%COLORS.length]}"></div><div class="legend-text">${cat} <span class="legend-pct">${Math.round(count/total*100)}%</span></div></div>`).join('');
}

function renderHeatmap() {
  const { brandNeedMatrix, brandStats } = analysisData;
  const brands = Object.keys(brandStats).sort();
  const needs = Object.keys(NEED_LABELS);
  document.getElementById('heatmapTable').innerHTML = `<thead><tr><th>Brand</th>${needs.map(n => `<th>${NEED_LABELS[n][0]}</th>`).join('')}</tr></thead><tbody>${brands.map(b => `<tr><td>${b}</td>${needs.map(n => `<td><span class="heat-cell">${brandNeedMatrix[b]?.[n] || '–'}</span></td>`).join('')}</tr>`).join('')}</tbody>`;
}

function renderFilters() {
  const needs = ['ALL', ...Object.keys(NEED_LABELS)];
  document.getElementById('filterRow').innerHTML = needs.map(n => `<button class="filter-btn ${n === filterNeed ? 'active' : ''}" onclick="setFilter('${n}')">${n === 'ALL' ? 'All' : NEED_LABELS[n]}</button>`).join('');
}

function setFilter(need) { filterNeed = need; reviewPage = 1; renderFilters(); renderReviews(); }

function renderReviews() {
  const filtered = filterNeed === 'ALL' ? allReviews : allReviews.filter(r => { try { return JSON.parse(r.detected_unmet_needs).includes(filterNeed); } catch(e) { return false; } });
  const slice = filtered.slice((reviewPage - 1) * PAGE_SIZE, reviewPage * PAGE_SIZE);
  document.getElementById('reviewsTbody').innerHTML = slice.map(r => `<tr><td>${r.competitor_brand}</td><td>${r.product_reviewed}</td><td>${r.rating}★</td><td class="rt-text">${r.review_text}</td><td>${r.helpful_votes}</td></tr>`).join('');
  document.getElementById('pagination').innerHTML = `<button onclick="goPage(${reviewPage-1})">Prev</button><span>${reviewPage}</span><button onclick="goPage(${reviewPage+1})">Next</button>`;
}

function goPage(p) { reviewPage = p; renderReviews(); }

async function init() {
  await fetchAll();
  analyse();
  document.getElementById('loader').classList.add('hidden');
  document.getElementById('app').style.display = 'block';
  render();
}

init();