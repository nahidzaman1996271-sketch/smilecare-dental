/**
 * SmileCare Dental EHR — Interactive Dental Chart & Clinical Detail Modal Component
 * Displays 32 Permanent Teeth with FDI Precision, Vector-Crisp Anatomy, Search & Filters,
 * 5-Surface Odontograms (M, D, O/I, B, L), and Full EHR Detail Paneling (Sections A - E).
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SmileCareDentalChart = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Condition styling metadata
  const CONDITION_METADATA = {
    healthy: {
      name: 'Healthy',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      pillClass: 'bg-emerald-100 text-emerald-800',
      icon: 'fa-tooth',
      auraColor: 'rgba(16, 185, 129, 0.4)'
    },
    caries: {
      name: 'Caries / Cavity',
      badgeClass: 'bg-amber-50 text-amber-900 border-amber-400 font-bold',
      pillClass: 'bg-amber-100 text-amber-900',
      icon: 'fa-circle-dot',
      auraColor: 'rgba(245, 158, 11, 0.45)'
    },
    filled: {
      name: 'Filled Restoration',
      badgeClass: 'bg-blue-50 text-blue-900 border-blue-400',
      pillClass: 'bg-blue-100 text-blue-900',
      icon: 'fa-shield',
      auraColor: 'rgba(59, 130, 246, 0.45)'
    },
    root_canal_treated: {
      name: 'Root Canal Treated',
      badgeClass: 'bg-purple-50 text-purple-900 border-purple-400 font-bold',
      pillClass: 'bg-purple-100 text-purple-900',
      icon: 'fa-bolt',
      auraColor: 'rgba(168, 85, 247, 0.5)'
    },
    crowned: {
      name: 'Crowned / Prosthetic',
      badgeClass: 'bg-yellow-50 text-yellow-900 border-yellow-500 font-bold',
      pillClass: 'bg-yellow-100 text-yellow-900',
      icon: 'fa-crown',
      auraColor: 'rgba(234, 179, 8, 0.5)'
    },
    missing: {
      name: 'Missing / Extracted',
      badgeClass: 'bg-slate-100 text-slate-500 border-dashed border-slate-400',
      pillClass: 'bg-slate-200 text-slate-600',
      icon: 'fa-minus',
      auraColor: 'rgba(148, 163, 184, 0.3)'
    },
    impacted: {
      name: 'Impacted',
      badgeClass: 'bg-rose-50 text-rose-900 border-rose-400 font-bold',
      pillClass: 'bg-rose-100 text-rose-900',
      icon: 'fa-triangle-exclamation',
      auraColor: 'rgba(244, 63, 94, 0.45)'
    },
    implant: {
      name: 'Dental Implant',
      badgeClass: 'bg-teal-50 text-teal-900 border-teal-400 font-bold',
      pillClass: 'bg-teal-100 text-teal-900',
      icon: 'fa-screw',
      auraColor: 'rgba(20, 184, 166, 0.45)'
    },
    mobile: {
      name: 'Mobile Tooth',
      badgeClass: 'bg-red-50 text-red-900 border-2 border-red-500 font-bold',
      pillClass: 'bg-red-100 text-red-900',
      icon: 'fa-arrows-left-right',
      auraColor: 'rgba(239, 68, 68, 0.5)'
    }
  };

  /**
   * Main Dental Chart Controller Instance
   */
  function DentalChart(config) {
    this.containerId = config.containerId;
    this.isDoctor = !!config.isDoctor;
    this.patientId = config.patientId || null;
    this.onToothSelect = config.onToothSelect || null;
    this.onSaveTooth = config.onSaveTooth || null;

    this.chartData = {}; // Merged patient conditions { 16: { condition: 'caries', surface: 'occlusal', ... } }
    this.selectedToothNum = null;
    this.searchQuery = '';
    this.filterStatus = 'all';
    this.selectedSurface = 'full';

    this.init();
  }

  DentalChart.prototype.init = function () {
    this.injectModalHtml();
    this.render();
  };

  DentalChart.prototype.setChartData = function (chartPayload) {
    this.chartData = {};
    if (!chartPayload) return this.render();

    // Ingest FDI quadrants from API payload
    const quads = [
      ...(chartPayload.permanent?.q1_upper_right || []),
      ...(chartPayload.permanent?.q2_upper_left || []),
      ...(chartPayload.permanent?.q3_lower_left || []),
      ...(chartPayload.permanent?.q4_lower_right || []),
      ...(chartPayload.primary?.q5_upper_right || []),
      ...(chartPayload.primary?.q6_upper_left || []),
      ...(chartPayload.primary?.q7_lower_left || []),
      ...(chartPayload.primary?.q8_lower_right || [])
    ];

    quads.forEach(t => {
      if (t && t.tooth_number) {
        this.chartData[t.tooth_number] = t;
      }
    });

    this.render();
  };

  DentalChart.prototype.getToothMergedRecord = function (fdi) {
    const staticData = window.SmileCareTeeth ? window.SmileCareTeeth.getTooth(fdi) : null;
    const dynamicData = this.chartData[fdi] || this.chartData[Number(fdi)] || this.chartData[String(fdi)] || {};

    const condition = dynamicData.condition || staticData?.clinicalFindings?.condition || 'healthy';
    const surface = dynamicData.surface || staticData?.clinicalFindings?.surface || 'full';
    const notes = dynamicData.notes || staticData?.clinicalFindings?.notes || '';
    const lastUpdated = dynamicData.last_updated || staticData?.clinicalFindings?.assessedAt || '2026-10-18';

    return {
      ...(staticData || {}),
      fdiNumber: fdi,
      condition: condition,
      surface: surface,
      notes: notes,
      lastUpdated: lastUpdated,
      style: CONDITION_METADATA[condition] || CONDITION_METADATA.healthy
    };
  };

  /**
   * Render the Complete Dental Chart UI
   */
  DentalChart.prototype.render = function () {
    const container = document.getElementById(this.containerId);
    if (!container) return;

    const upperTeeth = window.SmileCareTeeth ? window.SmileCareTeeth.upperOrder : [18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28];
    const lowerTeeth = window.SmileCareTeeth ? window.SmileCareTeeth.lowerOrder : [48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38];

    const q1 = upperTeeth.filter(n => n >= 11 && n <= 18);
    const q2 = upperTeeth.filter(n => n >= 21 && n <= 28);
    const q4 = lowerTeeth.filter(n => n >= 41 && n <= 48);
    const q3 = lowerTeeth.filter(n => n >= 31 && n <= 38);

    container.innerHTML = `
      <div class="space-y-4">
        <!-- Controls Bar: Search & Status Filter -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <div class="relative flex-1 max-w-md">
            <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="${this.containerId}_search" value="${this.escapeHtml(this.searchQuery)}"
              placeholder="Search by tooth # (e.g. 16, 46) or name (e.g. Canine, Molar)..."
              class="w-full pl-9 pr-3 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition" />
          </div>

          <div class="flex items-center gap-2">
            <label class="text-[11px] font-bold text-slate-500 uppercase tracking-wider shrink-0">Filter Status:</label>
            <select id="${this.containerId}_filter" class="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-slate-50 text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 transition">
              <option value="all" ${this.filterStatus === 'all' ? 'selected' : ''}>All 32 Teeth</option>
              <option value="healthy" ${this.filterStatus === 'healthy' ? 'selected' : ''}>Healthy</option>
              <option value="caries" ${this.filterStatus === 'caries' ? 'selected' : ''}>Caries / Cavity</option>
              <option value="filled" ${this.filterStatus === 'filled' ? 'selected' : ''}>Filled Restoration</option>
              <option value="root_canal_treated" ${this.filterStatus === 'root_canal_treated' ? 'selected' : ''}>Root Canal Treated</option>
              <option value="crowned" ${this.filterStatus === 'crowned' ? 'selected' : ''}>Crowned</option>
              <option value="missing" ${this.filterStatus === 'missing' ? 'selected' : ''}>Missing</option>
              <option value="impacted" ${this.filterStatus === 'impacted' ? 'selected' : ''}>Impacted</option>
              <option value="implant" ${this.filterStatus === 'implant' ? 'selected' : ''}>Implant</option>
            </select>
          </div>
        </div>

        <!-- Real-Time Interactive Tooth Inspector Bar (Always 100% visible, zero clipping) -->
        <div id="${this.containerId}_liveInfoBar" class="tooth-live-infobar bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-2xs transition-all duration-200">
          <!-- Populated by resetLiveInfoBar() -->
        </div>

        <!-- Master Dental Arch Container (Zero Vertical Scrolling, 100% Visibility) -->
        <div class="dental-chart-viewport bg-slate-50/90 p-4 sm:p-6 rounded-3xl border border-slate-200 shadow-2xs overflow-x-auto overflow-y-hidden custom-scrollbar" style="overflow-y: hidden !important; max-height: none !important;">
          <div class="min-w-[940px] space-y-5">

            <!-- UPPER JAW (MAXILLA) HEADER -->
            <div class="flex items-center justify-between px-2">
              <span class="text-[11px] font-extrabold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-teal-500"></span> Quadrant 1 (Upper Right)
              </span>
              <span class="text-xs font-black text-slate-700 uppercase tracking-widest bg-white px-3 py-1 rounded-full border border-slate-200 shadow-2xs">
                Upper Jaw (Maxilla)
              </span>
              <span class="text-[11px] font-extrabold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                Quadrant 2 (Upper Left) <span class="w-2 h-2 rounded-full bg-teal-500"></span>
              </span>
            </div>

            <!-- UPPER JAW TEETH ROW WITH QUADRANT MIDLINE -->
            <div class="grid grid-cols-2 gap-4 relative">
              <!-- Q1 (18 to 11) -->
              <div class="flex justify-end gap-1.5 sm:gap-2">
                ${q1.map(fdi => this.renderToothCardHtml(fdi, true)).join('')}
              </div>

              <!-- Vertical Midline Separator -->
              <div class="absolute left-1/2 top-0 bottom-0 -translate-x-1/2 w-0.5 border-r-2 border-dashed border-teal-300 pointer-events-none z-10" title="Maxillary Midline"></div>

              <!-- Q2 (21 to 28) -->
              <div class="flex justify-start gap-1.5 sm:gap-2">
                ${q2.map(fdi => this.renderToothCardHtml(fdi, true)).join('')}
              </div>
            </div>

            <!-- HORIZONTAL OCCLUSAL PLANE MIDLINE -->
            <div class="relative flex items-center justify-center my-4">
              <div class="border-t-2 border-dashed border-slate-300 w-full"></div>
              <span class="absolute bg-white border border-slate-200 text-slate-600 px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shadow-2xs flex items-center gap-2">
                <i class="fa-solid fa-arrows-up-down text-teal-600 text-[10px]"></i>
                Occlusal Plane Midline
              </span>
            </div>

            <!-- LOWER JAW TEETH ROW WITH QUADRANT MIDLINE -->
            <div class="grid grid-cols-2 gap-4 relative">
              <!-- Q4 (48 to 41) -->
              <div class="flex justify-end gap-1.5 sm:gap-2">
                ${q4.map(fdi => this.renderToothCardHtml(fdi, false)).join('')}
              </div>

              <!-- Vertical Midline Separator -->
              <div class="absolute left-1/2 top-0 bottom-0 -translate-x-1/2 w-0.5 border-r-2 border-dashed border-teal-300 pointer-events-none z-10" title="Mandibular Midline"></div>

              <!-- Q3 (31 to 38) -->
              <div class="flex justify-start gap-1.5 sm:gap-2">
                ${q3.map(fdi => this.renderToothCardHtml(fdi, false)).join('')}
              </div>
            </div>

            <!-- LOWER JAW (MANDIBLE) FOOTER -->
            <div class="flex items-center justify-between px-2 pt-1">
              <span class="text-[11px] font-extrabold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-teal-500"></span> Quadrant 4 (Lower Right)
              </span>
              <span class="text-xs font-black text-slate-700 uppercase tracking-widest bg-white px-3 py-1 rounded-full border border-slate-200 shadow-2xs">
                Lower Jaw (Mandible)
              </span>
              <span class="text-[11px] font-extrabold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                Quadrant 3 (Lower Left) <span class="w-2 h-2 rounded-full bg-teal-500"></span>
              </span>
            </div>

          </div>
        </div>
      </div>
    `;

    this.bindEvents();
    this.resetLiveInfoBar();
  };

  /**
   * Reset Live Info Bar to Default 32-Tooth Permanent Overview
   */
  DentalChart.prototype.resetLiveInfoBar = function () {
    const bar = document.getElementById(`${this.containerId}_liveInfoBar`);
    if (!bar) return;

    bar.innerHTML = `
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3">
          <span class="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-sm shrink-0 border border-teal-200/60 shadow-2xs">
            <i class="fa-solid fa-tooth"></i>
          </span>
          <div>
            <div class="text-xs font-black text-slate-800 flex items-center gap-2">
              <span>FDI Permanent Dentition</span>
              <span class="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">32 Adult Teeth</span>
            </div>
            <div class="text-[11px] text-slate-500">
              Hover over any tooth to view its complete anatomical name & details • Click to open 5-surface clinical record.
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2 text-[10px] font-bold text-slate-400">
          <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-teal-500"></span> Q1 Maxilla UR</span>
          <span class="text-slate-300">•</span>
          <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-teal-500"></span> Q2 Maxilla UL</span>
          <span class="text-slate-300">•</span>
          <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-teal-500"></span> Q3 Mandible LL</span>
          <span class="text-slate-300">•</span>
          <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-teal-500"></span> Q4 Mandible LR</span>
        </div>
      </div>
    `;
  };

  /**
   * Update Live Info Bar on Tooth Hover / Focus with Full Anatomical Details
   */
  DentalChart.prototype.updateLiveInfoBar = function (fdi) {
    const bar = document.getElementById(`${this.containerId}_liveInfoBar`);
    if (!bar) return;

    const t = this.getToothMergedRecord(fdi);
    const style = t.style;

    bar.innerHTML = `
      <div class="flex items-center justify-between gap-3 flex-wrap animate-in fade-in duration-150">
        <div class="flex items-center gap-3">
          <span class="w-10 h-10 rounded-xl bg-teal-600 text-white font-mono font-black text-base flex items-center justify-center shadow-xs shrink-0">
            #${t.fdiNumber}
          </span>
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h4 class="text-sm font-black text-slate-900">${this.escapeHtml(t.name)}</h4>
              <span class="px-2 py-0.5 rounded-md text-[10px] font-black ${style.pillClass} border ${style.badgeClass}">
                <i class="fa-solid ${style.icon} text-[9px] mr-1"></i>${style.name}
              </span>
              ${t.surface && t.surface !== 'full' ? `
                <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 font-mono">
                  Surface: ${t.surface.toUpperCase()}
                </span>
              ` : ''}
            </div>
            <div class="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
              <span class="font-bold text-slate-700">${this.escapeHtml(t.jaw)}</span>
              <span class="text-slate-300">•</span>
              <span>${this.escapeHtml(t.quadrant)} (${t.quadrantCode || ''})</span>
              <span class="text-slate-300">•</span>
              <span>Category: <strong>${this.escapeHtml(t.toothType || '')}</strong></span>
              <span class="text-slate-300">•</span>
              <span>Roots: <strong>${t.rootsCount || 1}</strong></span>
              <span class="text-slate-300">•</span>
              <span>Eruption: <strong>${t.eruptionAge || 'Permanent'}</strong></span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button type="button" onclick="window.__activeDentalChart.openToothDetails(${t.fdiNumber})"
            class="text-xs bg-teal-600 hover:bg-teal-700 text-white font-bold px-3 py-1.5 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer">
            <span>View Full Details</span>
            <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
          </button>
        </div>
      </div>
    `;
  };

  /**
   * Display Unclipped Global Floating Tooltip on Document Body
   */
  DentalChart.prototype.showGlobalTooltip = function (fdi, targetEl) {
    let tooltip = document.getElementById('smilecareGlobalToothTooltip');
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.id = 'smilecareGlobalToothTooltip';
      tooltip.style.cssText = 'position: fixed; pointer-events: none; z-index: 999999; display: none; transition: opacity 0.15s ease-out;';
      document.body.appendChild(tooltip);
    }

    const t = this.getToothMergedRecord(fdi);
    const style = t.style;
    const isUpper = (fdi >= 11 && fdi <= 28) || (fdi >= 51 && fdi <= 65);

    tooltip.innerHTML = `
      <div class="bg-slate-900/95 text-white backdrop-blur-md rounded-2xl p-3 shadow-2xl border border-slate-700/80 min-w-[210px] max-w-[260px] text-center">
        <div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-1 mb-1.5 text-[10px]">
          <span class="font-mono font-black text-teal-400 text-xs">#${t.fdiNumber}</span>
          <span class="text-slate-400 text-[10px] uppercase font-bold tracking-wider">${t.quadrant}</span>
        </div>
        <div class="font-black text-xs text-slate-100 leading-snug mb-1.5">${this.escapeHtml(t.name)}</div>
        <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold ${style.pillClass}">
          <i class="fa-solid ${style.icon} text-[9px]"></i>
          <span>${style.name}</span>
        </div>
        ${t.surface && t.surface !== 'full' ? `
          <div class="text-[9px] text-teal-300 mt-1 font-mono font-bold">Surface: ${t.surface.toUpperCase()}</div>
        ` : ''}
        <div class="text-[8px] text-teal-400 mt-1.5 border-t border-slate-800/80 pt-1 flex items-center justify-center gap-1 font-bold">
          <i class="fa-solid fa-hand-pointer text-[8px]"></i> Click to view full clinical details
        </div>
      </div>
    `;

    tooltip.style.display = 'block';
    tooltip.style.opacity = '1';

    // Position calculation with viewport boundaries
    const rect = targetEl.getBoundingClientRect();
    const tooltipWidth = 230;
    const tooltipHeight = 110;
    let left = rect.left + (rect.width / 2) - (tooltipWidth / 2);
    left = Math.max(12, Math.min(window.innerWidth - tooltipWidth - 12, left));

    let top;
    if (isUpper) {
      top = rect.bottom + 8;
    } else {
      top = rect.top - tooltipHeight - 8;
    }

    if (top < 10) top = rect.bottom + 8;
    if (top + tooltipHeight > window.innerHeight - 10) top = rect.top - tooltipHeight - 8;

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;

    this.updateLiveInfoBar(fdi);
  };

  /**
   * Hide Global Floating Tooltip
   */
  DentalChart.prototype.hideGlobalTooltip = function () {
    const tooltip = document.getElementById('smilecareGlobalToothTooltip');
    if (tooltip) {
      tooltip.style.display = 'none';
      tooltip.style.opacity = '0';
    }
    this.resetLiveInfoBar();
  };

  /**
   * Render individual Tooth Card with Anatomical SVG, Number, & Clean Status Badge
   */
  DentalChart.prototype.renderToothCardHtml = function (fdi, isUpper) {
    const t = this.getToothMergedRecord(fdi);
    const isSelected = this.selectedToothNum === fdi;
    const style = t.style;

    // Check if matches search/filter criteria
    const q = this.searchQuery.trim().toLowerCase();
    const matchesQuery = !q ||
      t.fdiNumber.toString().includes(q) ||
      t.name.toLowerCase().includes(q) ||
      (t.toothType && t.toothType.toLowerCase().includes(q));

    const matchesStatus = (this.filterStatus === 'all') || (t.condition.toLowerCase() === this.filterStatus);
    const isMuted = !(matchesQuery && matchesStatus);

    // Selected styling ring
    const selectedClass = isSelected ? 'ring-3 ring-teal-500 shadow-xl scale-105 border-teal-500 z-30' : '';
    const mutedClass = isMuted ? 'opacity-30 filter grayscale' : '';

    // Render Anatomical SVG
    const svgHtml = window.ToothSvgGenerator
      ? window.ToothSvgGenerator.render(fdi, t.condition, t.surface, { width: 48, height: 62 })
      : `<img src="/images/teeth/tooth-${fdi}.png" class="h-10 w-auto object-contain" alt="" />`;

    // Readable short badge text that never overflows or truncates
    let badgeLabel = 'Healthy';
    if (t.condition === 'caries') {
      badgeLabel = (t.surface && t.surface !== 'full') ? `Caries (${t.surface.charAt(0).toUpperCase()})` : 'Caries';
    } else if (t.condition === 'filled') {
      badgeLabel = (t.surface && t.surface !== 'full') ? `Filled (${t.surface.charAt(0).toUpperCase()})` : 'Filled';
    } else if (t.condition === 'root_canal_treated') {
      badgeLabel = 'RCT';
    } else if (t.condition === 'crowned') {
      badgeLabel = 'Crown';
    } else if (t.condition === 'missing') {
      badgeLabel = 'Missing';
    } else if (t.condition === 'impacted') {
      badgeLabel = 'Impacted';
    } else if (t.condition === 'implant') {
      badgeLabel = 'Implant';
    } else if (t.condition === 'mobile') {
      badgeLabel = 'Mobile';
    }

    return `
      <div class="tooth-wrapper relative inline-block group py-1" data-fdi="${fdi}">
        <button type="button"
          onclick="window.__activeDentalChart.openToothDetails(${fdi})"
          onmouseenter="window.__activeDentalChart.showGlobalTooltip(${fdi}, this)"
          onmouseleave="window.__activeDentalChart.hideGlobalTooltip()"
          onfocus="window.__activeDentalChart.showGlobalTooltip(${fdi}, this)"
          onblur="window.__activeDentalChart.hideGlobalTooltip()"
          class="tooth-card cond-${t.condition} ${selectedClass} ${mutedClass} relative overflow-hidden flex flex-col items-center justify-between w-12 sm:w-[54px] md:w-[58px] h-[106px] sm:h-[114px] p-1.5 rounded-2xl border ${style.badgeClass} cursor-pointer focus:outline-none select-none transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
          
          <!-- Enamel Specular Sweep Highlight -->
          <div class="tooth-sheen-sweep"></div>

          ${isUpper ? `
            <!-- Top: Prominent Bold FDI Number -->
            <span class="font-mono font-black text-xs sm:text-[13px] text-slate-800 z-10 leading-none">#${fdi}</span>
            <!-- Center: Vector-Crisp Anatomical Tooth SVG (Roots Point UP) -->
            <div class="tooth-svg-box flex-1 flex items-center justify-center my-0.5 pointer-events-none">
              ${svgHtml}
            </div>
            <!-- Bottom: Surface / Clinical Status Badge -->
            <span class="text-[9px] font-black uppercase tracking-tight text-center max-w-full px-1.5 py-0.5 rounded-md bg-white/90 border border-slate-200/80 shadow-2xs z-10 leading-tight">
              ${badgeLabel}
            </span>
          ` : `
            <!-- Top: Surface / Clinical Status Badge -->
            <span class="text-[9px] font-black uppercase tracking-tight text-center max-w-full px-1.5 py-0.5 rounded-md bg-white/90 border border-slate-200/80 shadow-2xs z-10 leading-tight">
              ${badgeLabel}
            </span>
            <!-- Center: Vector-Crisp Anatomical Tooth SVG (Roots Point DOWN) -->
            <div class="tooth-svg-box flex-1 flex items-center justify-center my-0.5 pointer-events-none">
              ${svgHtml}
            </div>
            <!-- Bottom: Prominent Bold FDI Number -->
            <span class="font-mono font-black text-xs sm:text-[13px] text-slate-800 z-10 leading-none">#${fdi}</span>
          `}
        </button>
      </div>
    `;
  };

  /**
   * Bind Filter & Search DOM Events
   */
  DentalChart.prototype.bindEvents = function () {
    const searchInput = document.getElementById(`${this.containerId}_search`);
    const filterSelect = document.getElementById(`${this.containerId}_filter`);

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value;
        this.render();
        // re-focus input
        const newSearch = document.getElementById(`${this.containerId}_search`);
        if (newSearch) {
          newSearch.focus();
          newSearch.setSelectionRange(newSearch.value.length, newSearch.value.length);
        }
      });
    }

    if (filterSelect) {
      filterSelect.addEventListener('change', (e) => {
        this.filterStatus = e.target.value;
        this.render();
      });
    }
  };

  /**
   * Inject the Clinical Detail Modal into the DOM if not present
   */
  DentalChart.prototype.injectModalHtml = function () {
    if (document.getElementById('smilecareToothModal')) return;

    const modalDiv = document.createElement('div');
    modalDiv.id = 'smilecareToothModal';
    modalDiv.className = 'fixed inset-0 z-50 hidden flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300';
    modalDiv.innerHTML = `
      <div class="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        
        <!-- Modal Header -->
        <div class="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-teal-900 via-teal-800 to-slate-900 text-white">
          <div class="flex items-center gap-4">
            <div id="modalToothIconBox" class="w-12 h-14 bg-white/10 rounded-2xl flex items-center justify-center border border-white/20 p-1">
              <!-- SVG will be dynamically injected here -->
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span id="modalToothFdiBadge" class="px-2 py-0.5 rounded-lg bg-teal-500 text-white font-mono font-black text-xs">#16</span>
                <span id="modalToothQuadrantBadge" class="text-teal-200 text-xs font-bold uppercase tracking-wider">Upper Right (Maxilla)</span>
              </div>
              <h3 id="modalToothFullName" class="text-base sm:text-lg font-black text-white mt-0.5">Upper Right First Molar</h3>
            </div>
          </div>
          <button type="button" onclick="window.__activeDentalChart.closeToothDetails()"
            class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center transition">
            <i class="fa-solid fa-xmark text-sm"></i>
          </button>
        </div>

        <!-- Modal Body (Scrollable Sections A - E) -->
        <div class="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6 text-slate-700">
          
          <!-- SECTION A: TOOTH INFORMATION & ANATOMY -->
          <div class="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div class="flex items-center justify-between border-b border-slate-200/80 pb-2">
              <span class="text-xs font-black text-teal-800 uppercase tracking-widest flex items-center gap-2">
                <i class="fa-solid fa-circle-info text-teal-600"></i> Section A: Anatomical Specification
              </span>
              <span id="modalToothTypeTag" class="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-bold">First Molar</span>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div class="p-2 bg-white rounded-xl border border-slate-200">
                <span class="text-[10px] text-slate-400 font-bold block uppercase">FDI Number</span>
                <span id="modalInfoFdi" class="font-mono font-black text-slate-800 text-sm">16</span>
              </div>
              <div class="p-2 bg-white rounded-xl border border-slate-200">
                <span class="text-[10px] text-slate-400 font-bold block uppercase">Jaw</span>
                <span id="modalInfoJaw" class="font-bold text-slate-800">Maxilla</span>
              </div>
              <div class="p-2 bg-white rounded-xl border border-slate-200">
                <span class="text-[10px] text-slate-400 font-bold block uppercase">Quadrant</span>
                <span id="modalInfoQuadrant" class="font-bold text-slate-800">Upper Right (Q1)</span>
              </div>
              <div class="p-2 bg-white rounded-xl border border-slate-200">
                <span class="text-[10px] text-slate-400 font-bold block uppercase">Eruption Age</span>
                <span id="modalInfoEruption" class="font-bold text-slate-800">6–7 years</span>
              </div>
            </div>

            <div>
              <span class="text-[11px] font-bold text-slate-500 block mb-1">Arch Position:</span>
              <p id="modalInfoPosition" class="text-xs text-slate-700 font-medium"></p>
            </div>

            <div>
              <span class="text-[11px] font-bold text-slate-500 block mb-1">Anatomical Description:</span>
              <p id="modalInfoDescription" class="text-xs text-slate-600 leading-relaxed bg-white p-3 rounded-xl border border-slate-200"></p>
            </div>
          </div>

          <!-- SECTION B: CURRENT CLINICAL FINDINGS & 5-SURFACE ODONTOGRAM -->
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
            <div class="flex items-center justify-between border-b border-slate-100 pb-2">
              <span class="text-xs font-black text-teal-800 uppercase tracking-widest flex items-center gap-2">
                <i class="fa-solid fa-stethoscope text-teal-600"></i> Section B: Clinical Findings & Surface Charting
              </span>
              <div id="modalConditionPill" class="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1.5">
                <i class="fa-solid fa-tooth text-[10px]"></i>
                <span id="modalConditionText">Healthy</span>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <!-- Interactive 5-Surface Odontogram Diagram -->
              <div class="flex flex-col items-center p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <span class="text-[11px] font-bold text-slate-600 mb-2">Interactive Surface Odontogram</span>
                
                <div class="relative w-36 h-36 flex items-center justify-center select-none">
                  <!-- Center Surface: Occlusal or Incisal -->
                  <button type="button" onclick="window.__activeDentalChart.selectSurface(this.dataset.surf)" id="surfBtn_center"
                    class="surf-btn absolute w-12 h-12 rounded-lg font-mono font-black text-xs flex items-center justify-center border-2 border-slate-300 bg-white hover:bg-teal-50 transition z-10" data-surf="O">
                    O
                  </button>
                  <!-- Top: Buccal / Facial -->
                  <button type="button" onclick="window.__activeDentalChart.selectSurface('B')" id="surfBtn_top"
                    class="surf-btn absolute top-0 w-24 h-9 rounded-t-xl font-mono font-bold text-[11px] flex items-center justify-center border-2 border-slate-300 bg-white hover:bg-teal-50 transition" data-surf="B">
                    B (Buccal)
                  </button>
                  <!-- Bottom: Lingual / Palatal -->
                  <button type="button" onclick="window.__activeDentalChart.selectSurface('L')" id="surfBtn_bottom"
                    class="surf-btn absolute bottom-0 w-24 h-9 rounded-b-xl font-mono font-bold text-[11px] flex items-center justify-center border-2 border-slate-300 bg-white hover:bg-teal-50 transition" data-surf="L">
                    L (Lingual)
                  </button>
                  <!-- Left: Mesial -->
                  <button type="button" onclick="window.__activeDentalChart.selectSurface('M')" id="surfBtn_left"
                    class="surf-btn absolute left-0 w-9 h-24 rounded-l-xl font-mono font-bold text-[11px] flex items-center justify-center border-2 border-slate-300 bg-white hover:bg-teal-50 transition" data-surf="M">
                    M
                  </button>
                  <!-- Right: Distal -->
                  <button type="button" onclick="window.__activeDentalChart.selectSurface('D')" id="surfBtn_right"
                    class="surf-btn absolute right-0 w-9 h-24 rounded-r-xl font-mono font-bold text-[11px] flex items-center justify-center border-2 border-slate-300 bg-white hover:bg-teal-50 transition" data-surf="D">
                    D
                  </button>
                </div>

                <div class="mt-2 text-center">
                  <span class="text-[10px] text-slate-400">Selected Surface:</span>
                  <span id="modalSelectedSurfaceLabel" class="text-xs font-mono font-bold text-teal-700 ml-1">FULL CROWN</span>
                </div>
              </div>

              <!-- Findings Details / Edit Form -->
              <div class="space-y-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Clinical Diagnosis:</label>
                  <p id="modalFindingsDiagnosis" class="text-xs font-semibold text-slate-800 bg-slate-50 p-2.5 rounded-xl border border-slate-200"></p>
                </div>

                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Symptoms Documented:</label>
                  <p id="modalFindingsSymptoms" class="text-xs text-slate-700 bg-slate-50 p-2 rounded-xl border border-slate-200">None</p>
                </div>

                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Examination Notes:</label>
                  <p id="modalFindingsNotes" class="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-200 leading-relaxed"></p>
                </div>
              </div>
            </div>

            <!-- Doctor Edit Form (Visible only if isDoctor) -->
            <div id="modalDoctorEditBox" class="hidden mt-4 pt-4 border-t border-slate-200 space-y-3">
              <span class="text-xs font-black text-teal-800 uppercase tracking-widest block">Update Clinical Diagnosis & Condition</span>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Tooth Health Condition *</label>
                  <select id="modalEditCondition" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold">
                    <option value="healthy">Healthy (Sound Enamel)</option>
                    <option value="caries">Caries / Cavitation</option>
                    <option value="filled">Filled (Restoration)</option>
                    <option value="root_canal_treated">Root Canal Treated (RCT)</option>
                    <option value="crowned">Crowned (PFM / Zirconia / Gold)</option>
                    <option value="missing">Missing / Extracted</option>
                    <option value="impacted">Impacted Tooth</option>
                    <option value="implant">Dental Implant Fixture</option>
                    <option value="mobile">Mobile Tooth</option>
                  </select>
                </div>

                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Surface Notation</label>
                  <select id="modalEditSurface" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold">
                    <option value="full">Full Crown / Unspecified</option>
                    <option value="occlusal">Occlusal (O)</option>
                    <option value="incisal">Incisal (I)</option>
                    <option value="mesial">Mesial (M)</option>
                    <option value="distal">Distal (D)</option>
                    <option value="buccal">Buccal / Facial (B/F)</option>
                    <option value="lingual">Lingual / Palatal (L/P)</option>
                    <option value="mo">Mesio-Occlusal (MO)</option>
                    <option value="do">Disto-Occlusal (DO)</option>
                    <option value="mod">Mesio-Occluso-Distal (MOD)</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="block text-[11px] font-bold text-slate-600 mb-1">Clinical Assessment Notes</label>
                <textarea id="modalEditNotes" rows="2" class="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-medium" placeholder="Record diagnostic notes, margin integrity, or planned intervention..."></textarea>
              </div>

              <div class="flex justify-end gap-2 pt-2">
                <button type="button" onclick="window.__activeDentalChart.saveToothCondition()"
                  class="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5">
                  <i class="fa-solid fa-floppy-disk"></i>
                  <span>Save Clinical Record</span>
                </button>
              </div>
            </div>
          </div>

          <!-- SECTION C: TREATMENT HISTORY -->
          <div class="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <span class="text-xs font-black text-teal-800 uppercase tracking-widest flex items-center gap-2">
              <i class="fa-solid fa-clock-rotate-left text-teal-600"></i> Section C: Treatment History & Interventions
            </span>
            <div id="modalTreatmentHistoryList" class="space-y-2 text-xs">
              <!-- Dynamic records -->
            </div>
          </div>

          <!-- SECTION D: DENTAL IMAGING & X-RAYS -->
          <div class="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <span class="text-xs font-black text-teal-800 uppercase tracking-widest flex items-center gap-2">
              <i class="fa-solid fa-film text-teal-600"></i> Section D: Imaging & Radiographs
            </span>
            <div id="modalImagingList" class="space-y-2 text-xs">
              <!-- Dynamic records -->
            </div>
          </div>

          <!-- SECTION E: PATIENT RECORD & RECALL RECOMMENDATION -->
          <div class="bg-teal-50/60 p-4 rounded-2xl border border-teal-200 space-y-3">
            <span class="text-xs font-black text-teal-900 uppercase tracking-widest flex items-center gap-2">
              <i class="fa-solid fa-shield-halved text-teal-700"></i> Section E: Patient EHR Record & Preventive Care
            </span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div class="p-2.5 bg-white rounded-xl border border-teal-200">
                <span class="text-[10px] text-teal-700 font-bold block uppercase">Next Recommended Review</span>
                <span id="modalRecordNextReview" class="font-bold text-slate-800">2027-02-18</span>
              </div>
              <div class="p-2.5 bg-white rounded-xl border border-teal-200">
                <span class="text-[10px] text-teal-700 font-bold block uppercase">Clinical Risk Profile</span>
                <span class="font-bold text-emerald-700">Low Caries Risk</span>
              </div>
            </div>
            <div>
              <span class="text-[11px] font-bold text-teal-900 block mb-1">Preventive Home Care Recommendation:</span>
              <p id="modalRecordRecommendation" class="text-xs text-teal-950 font-medium bg-white p-2.5 rounded-xl border border-teal-200"></p>
            </div>
          </div>

        </div>

        <!-- Modal Footer -->
        <div class="flex items-center justify-between px-6 py-3.5 bg-slate-100 border-t border-slate-200 text-xs">
          <span class="text-slate-500 font-medium">SmileCare EHR • Authenticated Clinical Document</span>
          <button type="button" onclick="window.__activeDentalChart.closeToothDetails()"
            class="px-4 py-2 bg-white hover:bg-slate-200 border border-slate-300 rounded-xl font-bold text-slate-700 transition">
            Close
          </button>
        </div>

      </div>
    `;

    document.body.appendChild(modalDiv);
  };

  /**
   * Open Tooth Detail Modal for a specific tooth
   */
  DentalChart.prototype.openToothDetails = function (fdi) {
    const t = this.getToothMergedRecord(fdi);
    this.selectedToothNum = fdi;
    this.render(); // highlight card

    const modal = document.getElementById('smilecareToothModal');
    if (!modal) return;

    // Header updates
    document.getElementById('modalToothFdiBadge').innerText = `#${t.fdiNumber}`;
    document.getElementById('modalToothQuadrantBadge').innerText = `${t.quadrant} • ${t.jaw}`;
    document.getElementById('modalToothFullName').innerText = t.name;

    // SVG icon in header
    const iconBox = document.getElementById('modalToothIconBox');
    if (iconBox && window.ToothSvgGenerator) {
      iconBox.innerHTML = window.ToothSvgGenerator.render(fdi, t.condition, t.surface, { width: 38, height: 50 });
    }

    // Section A
    document.getElementById('modalToothTypeTag').innerText = t.toothType;
    document.getElementById('modalInfoFdi').innerText = t.fdiNumber;
    document.getElementById('modalInfoJaw').innerText = t.jaw;
    document.getElementById('modalInfoQuadrant').innerText = `${t.quadrant} (${t.quadrantCode})`;
    document.getElementById('modalInfoEruption').innerText = t.eruptionAge || 'Fully developed';
    document.getElementById('modalInfoPosition').innerText = t.position || 'Standard arch position';
    document.getElementById('modalInfoDescription').innerText = t.anatomicalDescription || 'Permanent adult tooth structure.';

    // Section B
    const style = t.style;
    const condText = document.getElementById('modalConditionText');
    const condPill = document.getElementById('modalConditionPill');
    if (condText) condText.innerText = style.name;
    if (condPill) condPill.className = `px-2.5 py-1 rounded-lg text-xs font-bold ${style.pillClass} flex items-center gap-1.5`;

    // 5-Surface Button configuration (Occlusal vs Incisal)
    const centerBtn = document.getElementById('surfBtn_center');
    if (centerBtn) {
      const isChewingIncisal = t.chewingSurfaceType === 'incisal';
      centerBtn.innerText = isChewingIncisal ? 'I' : 'O';
      centerBtn.dataset.surf = isChewingIncisal ? 'incisal' : 'occlusal';
    }

    this.selectSurface(t.surface || 'full');

    document.getElementById('modalFindingsDiagnosis').innerText = t.notes || (t.clinicalFindings?.diagnosis || 'Sound enamel; no active structural pathology detected.');
    document.getElementById('modalFindingsSymptoms').innerText = t.clinicalFindings?.symptoms || 'Asymptomatic';
    document.getElementById('modalFindingsNotes').innerText = t.notes || (t.clinicalFindings?.notes || 'Normal interproximal contacts, healthy sulcus depth (<2mm).');

    // Doctor edit box toggle
    const doctorEditBox = document.getElementById('modalDoctorEditBox');
    if (doctorEditBox) {
      if (this.isDoctor) {
        doctorEditBox.classList.remove('hidden');
        document.getElementById('modalEditCondition').value = t.condition;
        document.getElementById('modalEditSurface').value = t.surface || 'full';
        document.getElementById('modalEditNotes').value = t.notes || '';
      } else {
        doctorEditBox.classList.add('hidden');
      }
    }

    // Section C: Treatment History
    const historyList = document.getElementById('modalTreatmentHistoryList');
    if (historyList) {
      const history = (t.treatmentHistory && t.treatmentHistory.length > 0)
        ? t.treatmentHistory
        : [{ procedure: 'Routine Preventive Examination & Assessment', date: t.lastUpdated, doctor: 'SmileCare Clinical Staff', outcome: 'Intact margins, healthy periodontal tissues' }];

      historyList.innerHTML = history.map(h => `
        <div class="p-3 bg-white rounded-xl border border-slate-200">
          <div class="flex items-center justify-between font-bold text-slate-800">
            <span>${this.escapeHtml(h.procedure)}</span>
            <span class="text-[10px] text-slate-400 font-mono">${h.date}</span>
          </div>
          <div class="text-[11px] text-teal-700 font-medium mt-0.5">${this.escapeHtml(h.doctor || '')}</div>
          ${h.materials ? `<div class="text-[10px] text-slate-500 mt-1">Materials: ${this.escapeHtml(h.materials)}</div>` : ''}
          ${h.outcome ? `<div class="text-[10px] text-emerald-700 font-medium mt-0.5">Outcome: ${this.escapeHtml(h.outcome)}</div>` : ''}
        </div>
      `).join('');
    }

    // Section D: Imaging
    const imagingList = document.getElementById('modalImagingList');
    if (imagingList) {
      const images = (t.imaging && t.imaging.length > 0)
        ? t.imaging
        : [{ type: 'Standard Diagnostic Radiograph', date: '2026-08-15', notes: 'Clear lamina dura, intact crestal bone, no apical pathology' }];

      imagingList.innerHTML = images.map(img => `
        <div class="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span class="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
              <i class="fa-solid fa-film text-xs"></i>
            </span>
            <div>
              <span class="font-bold text-slate-800 block text-xs">${this.escapeHtml(img.type)}</span>
              <span class="text-[10px] text-slate-500">${this.escapeHtml(img.notes || '')}</span>
            </div>
          </div>
          <span class="text-[10px] text-slate-400 font-mono font-bold">${img.date}</span>
        </div>
      `).join('');
    }

    // Section E: Patient Record
    document.getElementById('modalRecordNextReview').innerText = t.patientRecord?.nextReview || '2027-02-18';
    document.getElementById('modalRecordRecommendation').innerText = t.patientRecord?.recommendation || 'Maintain standard twice-daily brushing and daily interdental flossing.';

    // Show modal
    modal.classList.remove('hidden');

    if (typeof this.onToothSelect === 'function') {
      this.onToothSelect(t);
    }
  };

  /**
   * Close Detail Modal
   */
  DentalChart.prototype.closeToothDetails = function () {
    const modal = document.getElementById('smilecareToothModal');
    if (modal) modal.classList.add('hidden');
    this.selectedToothNum = null;
    this.render();
  };

  /**
   * Select a Surface on the Odontogram
   */
  DentalChart.prototype.selectSurface = function (surfKey) {
    this.selectedSurface = surfKey || 'full';
    const label = document.getElementById('modalSelectedSurfaceLabel');
    if (label) label.innerText = this.selectedSurface.toUpperCase();

    // highlight surface buttons
    const btns = document.querySelectorAll('.surf-btn');
    btns.forEach(btn => {
      const isActive = btn.dataset.surf?.toLowerCase() === this.selectedSurface.toLowerCase();
      if (isActive) {
        btn.className = btn.className.replace(/border-slate-300 bg-white/g, 'border-teal-500 bg-teal-100 font-black text-teal-900');
      } else {
        btn.className = btn.className.replace(/border-teal-500 bg-teal-100 font-black text-teal-900/g, 'border-slate-300 bg-white text-slate-700');
      }
    });

    const editSelect = document.getElementById('modalEditSurface');
    if (editSelect && this.selectedSurface !== 'full') {
      editSelect.value = this.selectedSurface.toLowerCase();
    }
  };

  /**
   * Doctor: Save Tooth Condition from Modal
   */
  DentalChart.prototype.saveToothCondition = async function () {
    const toothNum = parseInt(this.selectedToothNum, 10);
    if (!toothNum) return;

    const condition = document.getElementById('modalEditCondition').value;
    const surface = document.getElementById('modalEditSurface').value;
    const notes = document.getElementById('modalEditNotes').value.trim();

    // Update local state immediately
    this.chartData[toothNum] = {
      tooth_number: toothNum,
      condition: condition,
      surface: surface,
      notes: notes,
      last_updated: new Date().toISOString()
    };

    if (typeof this.onSaveTooth === 'function') {
      await this.onSaveTooth({ toothNum, condition, surface, notes });
    }

    this.closeToothDetails();
  };

  DentalChart.prototype.escapeHtml = function (str) {
    if (!str) return '';
    return str.toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  return {
    create: function (config) {
      const chart = new DentalChart(config);
      window.__activeDentalChart = chart;
      return chart;
    },
    CONDITION_METADATA: CONDITION_METADATA
  };
}));
