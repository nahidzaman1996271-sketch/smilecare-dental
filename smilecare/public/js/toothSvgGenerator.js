/**
 * SmileCare Dental EHR — High-Definition Anatomical Dental SVG Generator
 * Generates vector-crisp, anatomically accurate, 3D ivory-shaded tooth illustrations for all 32 FDI teeth.
 * Accurately distinguishes Incisors, Canines, Premolars, Molars, Wisdom teeth & Upper vs Lower orientation.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ToothSvgGenerator = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Generates a complete SVG markup string for a specific tooth with clinical condition styling.
   * @param {number|string} fdiNumber - FDI 2-digit notation (11-48, 51-85)
   * @param {string} condition - clinical condition ('healthy', 'caries', 'filled', 'root_canal_treated', 'crowned', 'missing', 'impacted', 'implant', 'mobile')
   * @param {string} surface - affected surface ('full', 'mesial', 'distal', 'occlusal', 'incisal', 'buccal', 'lingual')
   * @param {object} options - custom dimensions or styles { width: 70, height: 95, idSuffix: '' }
   */
  function renderToothSvg(fdiNumber, condition = 'healthy', surface = 'full', options = {}) {
    const fdi = parseInt(fdiNumber, 10);
    const cond = (condition || 'healthy').toLowerCase();
    const surf = (surface || 'full').toLowerCase();
    const isUpper = (fdi >= 11 && fdi <= 28) || (fdi >= 51 && fdi <= 65);
    const width = options.width || 68;
    const height = options.height || 94;
    const uid = `t${fdi}_${Math.random().toString(36).substr(2, 6)}`;

    // Normalize primary teeth to permanent anatomical equivalents
    let normFdi = fdi;
    if (fdi >= 51 && fdi <= 55) normFdi = fdi - 40; // 51->11, 52->12, 53->13, 54->14, 55->16
    if (fdi >= 61 && fdi <= 65) normFdi = fdi - 40; // 61->21, 62->22, 63->23, 64->24, 65->26
    if (fdi >= 71 && fdi <= 75) normFdi = fdi - 40; // 71->31, 72->32, 73->33, 74->34, 75->36
    if (fdi >= 81 && fdi <= 85) normFdi = fdi - 40; // 81->41, 82->42, 83->43, 84->44, 85->46

    // Identify tooth category
    const pos = normFdi % 10; // 1: central, 2: lateral, 3: canine, 4: 1st premolar, 5: 2nd premolar, 6: 1st molar, 7: 2nd molar, 8: 3rd molar

    // Palette Definitions
    const isCrowned = cond === 'crowned';
    const isImplant = cond === 'implant';
    const isMissing = cond === 'missing';
    const isRCT = cond === 'root_canal_treated';
    const isCaries = cond === 'caries';
    const isFilled = cond === 'filled';
    const isImpacted = cond === 'impacted';

    // Gradients based on condition
    let crownGradId = `crownGrad_${uid}`;
    let rootGradId = `rootGrad_${uid}`;

    let svgDefs = `
      <defs>
        <!-- Natural Ivory 3D Enamel Gradient -->
        <linearGradient id="${crownGradId}" x1="0%" y1="0%" x2="100%" y2="100%">
          ${isCrowned ? `
            <stop offset="0%" stop-color="#FEF08A" />
            <stop offset="35%" stop-color="#FACC15" />
            <stop offset="70%" stop-color="#EAB308" />
            <stop offset="100%" stop-color="#CA8A04" />
          ` : `
            <stop offset="0%" stop-color="#FFFFFF" />
            <stop offset="25%" stop-color="#FBF8EE" />
            <stop offset="60%" stop-color="#F2E8D3" />
            <stop offset="90%" stop-color="#E2D2B5" />
            <stop offset="100%" stop-color="#CDBB9B" />
          `}
        </linearGradient>

        <!-- Root Cementum Gradient -->
        <linearGradient id="${rootGradId}" x1="20%" y1="0%" x2="80%" y2="100%">
          ${isImplant ? `
            <stop offset="0%" stop-color="#94A3B8" />
            <stop offset="25%" stop-color="#64748B" />
            <stop offset="50%" stop-color="#334155" />
            <stop offset="75%" stop-color="#64748B" />
            <stop offset="100%" stop-color="#475569" />
          ` : isRCT ? `
            <stop offset="0%" stop-color="#F3E8FF" />
            <stop offset="50%" stop-color="#E9D5FF" />
            <stop offset="100%" stop-color="#C084FC" />
          ` : `
            <stop offset="0%" stop-color="#F1E8D5" />
            <stop offset="45%" stop-color="#E5D6BA" />
            <stop offset="85%" stop-color="#D4BE98" />
            <stop offset="100%" stop-color="#BF9D6C" />
          `}
        </linearGradient>

        <!-- Specular Highlight -->
        <linearGradient id="specular_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.85" />
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.1" />
        </linearGradient>

        <!-- Cervical Margin Shadow -->
        <radialGradient id="cervical_${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#927344" stop-opacity="0.4" />
          <stop offset="100%" stop-color="#927344" stop-opacity="0" />
        </radialGradient>

        <!-- Titanium Screw Threading Pattern for Implant -->
        <pattern id="implantThreads_${uid}" width="10" height="6" patternUnits="userSpaceOnUse">
          <line x1="0" y1="2" x2="10" y2="2" stroke="#1E293B" stroke-width="1.5" />
          <line x1="0" y1="4" x2="10" y2="4" stroke="#94A3B8" stroke-width="0.8" />
        </pattern>
      </defs>
    `;

    // Opacity / Transform for missing or impacted
    let groupAttrs = '';
    if (isMissing) {
      groupAttrs = 'opacity="0.35" stroke-dasharray="3,2"';
    } else if (isImpacted) {
      groupAttrs = `transform="rotate(${isUpper ? '18' : '-18'} 50 60)"`;
    }

    // Geometry Generation by Anatomical Type
    let anatomyMarkup = '';

    if (isImplant) {
      // SPECIAL RENDER: TITANIUM OSSEOINTEGRATED IMPLANT
      anatomyMarkup = renderImplantAnatomy(isUpper, crownGradId, rootGradId, uid);
    } else if (isUpper) {
      // UPPER ARCH (Roots Point UP [y: 10 to 60], Crown Points DOWN [y: 55 to 110])
      switch (pos) {
        case 1: // Upper Central Incisor (11, 21)
          anatomyMarkup = renderUpperCentralIncisor(crownGradId, rootGradId, uid);
          break;
        case 2: // Upper Lateral Incisor (12, 22)
          anatomyMarkup = renderUpperLateralIncisor(crownGradId, rootGradId, uid);
          break;
        case 3: // Upper Canine (13, 23)
          anatomyMarkup = renderUpperCanine(crownGradId, rootGradId, uid);
          break;
        case 4: // Upper 1st Premolar (14, 24) - Two Roots
          anatomyMarkup = renderUpperFirstPremolar(crownGradId, rootGradId, uid);
          break;
        case 5: // Upper 2nd Premolar (15, 25) - Single Root
          anatomyMarkup = renderUpperSecondPremolar(crownGradId, rootGradId, uid);
          break;
        case 6: // Upper 1st Molar (16, 26) - Three Distinct Roots + Carabelli
          anatomyMarkup = renderUpperFirstMolar(crownGradId, rootGradId, uid);
          break;
        case 7: // Upper 2nd Molar (17, 27) - Three Compact Roots
          anatomyMarkup = renderUpperSecondMolar(crownGradId, rootGradId, uid);
          break;
        case 8: // Upper 3rd Molar (18, 28) - Wisdom Tooth, Fused Roots
        default:
          anatomyMarkup = renderUpperThirdMolar(crownGradId, rootGradId, uid);
          break;
      }
    } else {
      // LOWER ARCH (Crown Points UP [y: 10 to 65], Roots Point DOWN [y: 60 to 110])
      switch (pos) {
        case 1: // Lower Central Incisor (31, 41) - Smallest Symmetrical Chisel
          anatomyMarkup = renderLowerCentralIncisor(crownGradId, rootGradId, uid);
          break;
        case 2: // Lower Lateral Incisor (32, 42)
          anatomyMarkup = renderLowerLateralIncisor(crownGradId, rootGradId, uid);
          break;
        case 3: // Lower Canine (33, 43) - Slender Pointed
          anatomyMarkup = renderLowerCanine(crownGradId, rootGradId, uid);
          break;
        case 4: // Lower 1st Premolar (34, 44) - Sharp Buccal Cusp
          anatomyMarkup = renderLowerFirstPremolar(crownGradId, rootGradId, uid);
          break;
        case 5: // Lower 2nd Premolar (35, 45) - Squarish 3-Cusp
          anatomyMarkup = renderLowerSecondPremolar(crownGradId, rootGradId, uid);
          break;
        case 6: // Lower 1st Molar (36, 46) - 5 Cusps & Two Massive Roots
          anatomyMarkup = renderLowerFirstMolar(crownGradId, rootGradId, uid);
          break;
        case 7: // Lower 2nd Molar (37, 47) - 4 Cusps (+) & Two Parallel Roots
          anatomyMarkup = renderLowerSecondMolar(crownGradId, rootGradId, uid);
          break;
        case 8: // Lower 3rd Molar (38, 48) - Lower Wisdom Tooth
        default:
          anatomyMarkup = renderLowerThirdMolar(crownGradId, rootGradId, uid);
          break;
      }
    }

    // Condition Badges / Pathology Graphics
    let pathologyOverlays = '';

    if (isRCT) {
      // Magenta/Purple Endodontic Canal Fill Line (Gutta Percha)
      if (isUpper) {
        pathologyOverlays += `<path d="M50 75 Q50 45 47 18 M50 75 Q53 45 54 22" stroke="#A855F7" stroke-width="2.5" stroke-linecap="round" fill="none" filter="drop-shadow(0 0 2px #C084FC)"/>`;
      } else {
        pathologyOverlays += `<path d="M50 45 Q46 75 42 102 M50 45 Q54 75 58 102" stroke="#A855F7" stroke-width="2.5" stroke-linecap="round" fill="none" filter="drop-shadow(0 0 2px #C084FC)"/>`;
      }
    }

    if (isCaries) {
      // Cavitated Dark Lesion based on surface
      const cariesFill = '#78350F';
      const cariesHalo = '#FEF3C7';
      if (surf === 'mesial') {
        pathologyOverlays += `<ellipse cx="28" cy="${isUpper ? '85' : '35'}" rx="4.5" ry="5.5" fill="${cariesFill}" stroke="${cariesHalo}" stroke-width="1.5"/>`;
      } else if (surf === 'distal') {
        pathologyOverlays += `<ellipse cx="72" cy="${isUpper ? '85' : '35'}" rx="4.5" ry="5.5" fill="${cariesFill}" stroke="${cariesHalo}" stroke-width="1.5"/>`;
      } else if (surf === 'buccal') {
        pathologyOverlays += `<ellipse cx="50" cy="${isUpper ? '70' : '50'}" rx="6" ry="4" fill="${cariesFill}" stroke="${cariesHalo}" stroke-width="1.5"/>`;
      } else {
        // Central Occlusal / Incisal Pit
        const cy = isUpper ? '96' : '22';
        pathologyOverlays += `
          <g filter="drop-shadow(0 0 2px rgba(120,53,15,0.6))">
            <ellipse cx="50" cy="${cy}" rx="6.5" ry="4" fill="${cariesFill}" stroke="${cariesHalo}" stroke-width="1.2"/>
            <path d="M44 ${cy} Q50 ${Number(cy) + 1} 56 ${cy}" stroke="#451A03" stroke-width="1.5" fill="none"/>
          </g>
        `;
      }
    }

    if (isFilled) {
      // Restorative Inlay (Composite White / Silver-Blue)
      const fillStroke = '#0284C7';
      const fillBody = '#38BDF8';
      const cy = isUpper ? '92' : '28';
      pathologyOverlays += `
        <g filter="drop-shadow(0 1px 2px rgba(2,132,199,0.4))">
          <polygon points="40,${Number(cy)-4} 60,${Number(cy)-4} 57,${Number(cy)+5} 43,${Number(cy)+5}" fill="${fillBody}" stroke="${fillStroke}" stroke-width="1.2" rx="2"/>
          <line x1="45" y1="${cy}" x2="55" y2="${cy}" stroke="#E0F2FE" stroke-width="1.2"/>
        </g>
      `;
    }

    if (isCrowned) {
      // Golden Crown Clasp Highlight
      const crownY = isUpper ? '62' : '46';
      pathologyOverlays += `
        <path d="M26 ${crownY} Q50 ${isUpper ? '58' : '50'} 74 ${crownY}" stroke="#FEF08A" stroke-width="2" fill="none" opacity="0.9" />
      `;
    }

    return `
      <svg viewBox="0 0 100 120" width="${width}" height="${height}" class="tooth-anatomy-svg drop-shadow-sm select-none" xmlns="http://www.w3.org/2000/svg">
        ${svgDefs}
        <g ${groupAttrs}>
          ${anatomyMarkup}
          ${pathologyOverlays}
        </g>
      </svg>
    `;
  }

  // ==========================================
  // UPPER JAW ANATOMY BUILDERS (Roots UP, Crown DOWN)
  // ==========================================

  function renderUpperCentralIncisor(crownGrad, rootGrad, uid) {
    return `
      <!-- Single Conical Root (Points UP) -->
      <path d="M37 60 C38 42 43 14 50 10 C57 14 62 42 63 60 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <!-- Cervical Margin Shadow -->
      <ellipse cx="50" cy="60" rx="14" ry="3" fill="#A88B5D" opacity="0.35"/>
      <!-- Chisel-Shaped Crown (Points DOWN) -->
      <path d="M34 60 C32 75 30 92 31 106 C38 107 62 107 69 106 C70 92 68 75 66 60 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <!-- Straight Incisal Edge with Translucent Glaze -->
      <path d="M31 106 Q50 107.5 69 106" stroke="#94A3B8" stroke-width="2.2" opacity="0.6"/>
      <!-- Labial Developmental Lobes -->
      <path d="M42 64 L41 98 M58 64 L59 98" stroke="#FFFFFF" stroke-width="1.2" opacity="0.75" stroke-linecap="round"/>
      <ellipse cx="40" cy="74" rx="4" ry="12" fill="url(#specular_${uid})" opacity="0.5"/>
    `;
  }

  function renderUpperLateralIncisor(crownGrad, rootGrad, uid) {
    return `
      <!-- Slender Root with Distal Curve (Points UP) -->
      <path d="M39 60 C40 42 46 16 53 12 C57 16 61 42 61 60 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="50" cy="60" rx="12" ry="2.5" fill="#A88B5D" opacity="0.35"/>
      <!-- Narrower Chisel Crown with Rounded Distal Corner -->
      <path d="M36 60 C34 74 33 90 34 104 C40 105 60 105 65 102 C67 88 66 74 64 60 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <!-- Incisal Edge -->
      <path d="M34 104 Q50 105 65 102" stroke="#94A3B8" stroke-width="2" opacity="0.6"/>
      <!-- Labial Groove -->
      <path d="M44 65 L43 96 M55 65 L56 94" stroke="#FFFFFF" stroke-width="1" opacity="0.7" stroke-linecap="round"/>
      <ellipse cx="43" cy="74" rx="3.5" ry="10" fill="url(#specular_${uid})" opacity="0.5"/>
    `;
  }

  function renderUpperCanine(crownGrad, rootGrad, uid) {
    return `
      <!-- Massive Robust Root (Longest Root, Points UP) -->
      <path d="M35 58 C37 38 44 10 50 6 C56 10 63 38 65 58 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.9"/>
      <ellipse cx="50" cy="58" rx="16" ry="3" fill="#A88B5D" opacity="0.4"/>
      <!-- Powerful Crown with Sharp Spear-Like Cusp -->
      <path d="M32 58 C28 72 29 88 32 98 L50 110 L68 98 C71 88 72 72 68 58 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.9"/>
      <!-- Prominent Labial Ridge Down Center -->
      <path d="M50 59 L50 109" stroke="#FFFFFF" stroke-width="2" opacity="0.85" stroke-linecap="round"/>
      <!-- Mesial & Distal Cusp Slopes -->
      <path d="M32 98 L50 110 L68 98" stroke="#94A3B8" stroke-width="2" opacity="0.6"/>
      <ellipse cx="40" cy="72" rx="4" ry="10" fill="url(#specular_${uid})" opacity="0.5"/>
    `;
  }

  function renderUpperFirstPremolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Distinct Bifurcated Double Roots (Buccal & Palatal, Points UP) -->
      <path d="M36 56 C37 40 40 18 43 14 C46 22 47 38 48 50 C49 38 52 24 55 16 C59 20 62 40 64 56 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="50" cy="56" rx="16" ry="3" fill="#A88B5D" opacity="0.35"/>
      <!-- Bicuspid Crown with Two Cusps -->
      <path d="M30 56 C26 72 27 88 33 100 Q40 104 50 100 Q60 104 67 100 C73 88 74 72 70 56 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <!-- Central Developmental Occlusal Groove -->
      <path d="M38 98 Q50 96 62 98" stroke="#B89B6C" stroke-width="1.3" fill="none"/>
      <!-- Cusp Ridge Highlights -->
      <path d="M33 100 L40 92 M67 100 L60 92" stroke="#FFFFFF" stroke-width="1.2" opacity="0.7"/>
      <ellipse cx="40" cy="70" rx="5" ry="8" fill="url(#specular_${uid})" opacity="0.45"/>
    `;
  }

  function renderUpperSecondPremolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Single Tapered Root (Points UP) -->
      <path d="M36 56 C38 38 45 16 50 14 C55 16 62 38 64 56 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="50" cy="56" rx="15" ry="3" fill="#A88B5D" opacity="0.35"/>
      <!-- Rounded Bicuspid Crown with Equal Cusps -->
      <path d="M29 56 C26 72 27 88 34 100 Q42 103 50 100 Q58 103 66 100 C73 88 74 72 71 56 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <path d="M37 98 Q50 96 63 98" stroke="#B89B6C" stroke-width="1.2" fill="none"/>
      <ellipse cx="42" cy="70" rx="4.5" ry="8" fill="url(#specular_${uid})" opacity="0.45"/>
    `;
  }

  function renderUpperFirstMolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Three Divergent Roots: Mesiobuccal, Distobuccal, Palatal (Points UP) -->
      <!-- Palatal Root (Center Long) -->
      <path d="M45 52 C46 32 49 12 51 8 C53 12 55 32 55 52 Z" fill="#D4BE98" stroke="#B89B6C" stroke-width="0.7"/>
      <!-- Mesiobuccal & Distobuccal Roots (Spreading Left & Right) -->
      <path d="M26 52 C28 36 34 18 38 12 C41 18 43 36 45 52 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <path d="M55 52 C57 36 60 18 64 12 C68 18 72 36 74 52 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="50" cy="53" rx="24" ry="4" fill="#A88B5D" opacity="0.4"/>
      <!-- Broad Rhomboidal 4-Cusp Crown with Cusp of Carabelli -->
      <path d="M22 53 C18 70 19 88 26 100 Q36 104 50 100 Q64 104 74 100 C81 88 82 70 78 53 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.9"/>
      <!-- Oblique Ridge & Occlusal Fissures -->
      <path d="M30 96 Q50 90 70 96 M50 90 L50 100 M40 86 Q50 92 60 86" stroke="#9A7B4F" stroke-width="1.4" fill="none" opacity="0.85"/>
      <!-- Cusp of Carabelli Accent (Lingual aspect) -->
      <path d="M24 74 C22 80 23 88 26 92" stroke="#FFFFFF" stroke-width="1" opacity="0.6"/>
      <ellipse cx="38" cy="68" rx="6" ry="8" fill="url(#specular_${uid})" opacity="0.5"/>
      <ellipse cx="62" cy="68" rx="5" ry="7" fill="url(#specular_${uid})" opacity="0.4"/>
    `;
  }

  function renderUpperSecondMolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Three Compact Roots (Points UP) -->
      <path d="M28 52 C30 36 36 20 40 14 C43 20 45 36 46 52 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <path d="M54 52 C55 36 58 20 62 14 C66 20 70 36 72 52 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <path d="M46 52 C47 34 50 16 52 10 C54 16 56 34 55 52 Z" fill="#D4BE98" stroke="#B89B6C" stroke-width="0.6"/>
      <ellipse cx="50" cy="53" rx="22" ry="3.5" fill="#A88B5D" opacity="0.4"/>
      <!-- Four-Cusp Crown -->
      <path d="M24 53 C20 70 21 88 28 99 Q38 103 50 99 Q62 103 72 99 C79 88 80 70 76 53 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <path d="M32 95 Q50 91 68 95 M50 91 L50 99" stroke="#9A7B4F" stroke-width="1.3" fill="none" opacity="0.85"/>
      <ellipse cx="40" cy="68" rx="5" ry="7" fill="url(#specular_${uid})" opacity="0.45"/>
    `;
  }

  function renderUpperThirdMolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Fused Conical Roots (Wisdom Tooth, Points UP) -->
      <path d="M34 53 C36 38 44 18 50 14 C56 18 64 38 66 53 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="50" cy="53" rx="18" ry="3.5" fill="#A88B5D" opacity="0.4"/>
      <!-- Rounded 3-4 Cusp Crown with Irregular Grooves -->
      <path d="M26 53 C22 68 23 85 30 96 Q40 100 50 96 Q60 100 70 96 C77 85 78 68 74 53 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <path d="M34 92 Q50 88 66 92 M44 86 Q50 90 56 86" stroke="#9A7B4F" stroke-width="1.2" fill="none" opacity="0.8"/>
      <ellipse cx="42" cy="68" rx="5" ry="7" fill="url(#specular_${uid})" opacity="0.4"/>
    `;
  }

  // ==========================================
  // LOWER JAW ANATOMY BUILDERS (Crown UP, Roots DOWN)
  // ==========================================

  function renderLowerCentralIncisor(crownGrad, rootGrad, uid) {
    return `
      <!-- Delicate Chisel Crown (Points UP) -->
      <path d="M35 60 C33 46 32 30 33 16 C39 15 61 15 67 16 C68 30 67 46 65 60 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <path d="M33 16 Q50 14.5 67 16" stroke="#94A3B8" stroke-width="2" opacity="0.6"/>
      <ellipse cx="50" cy="60" rx="13" ry="2.5" fill="#A88B5D" opacity="0.35"/>
      <!-- Single Slender Flat Root (Points DOWN) -->
      <path d="M38 60 C39 78 44 104 50 110 C56 104 61 78 62 60 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <path d="M43 22 L42 54 M57 22 L58 54" stroke="#FFFFFF" stroke-width="1" opacity="0.7" stroke-linecap="round"/>
      <ellipse cx="42" cy="46" rx="3.5" ry="10" fill="url(#specular_${uid})" opacity="0.45"/>
    `;
  }

  function renderLowerLateralIncisor(crownGrad, rootGrad, uid) {
    return `
      <!-- Chisel Crown with Slight Distal Slant (Points UP) -->
      <path d="M34 60 C32 46 32 28 34 16 C40 15 60 15 66 18 C67 30 67 46 65 60 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <path d="M34 16 Q50 15 66 18" stroke="#94A3B8" stroke-width="2" opacity="0.6"/>
      <ellipse cx="50" cy="60" rx="14" ry="2.5" fill="#A88B5D" opacity="0.35"/>
      <!-- Single Tapered Root (Points DOWN) -->
      <path d="M38 60 C39 78 44 104 50 110 C56 104 61 78 62 60 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="43" cy="46" rx="4" ry="10" fill="url(#specular_${uid})" opacity="0.45"/>
    `;
  }

  function renderLowerCanine(crownGrad, rootGrad, uid) {
    return `
      <!-- Slender Crown with Pointed Cusp (Points UP) -->
      <path d="M33 60 C30 46 30 30 33 22 L50 10 L67 22 C70 30 70 46 67 60 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.9"/>
      <path d="M33 22 L50 10 L67 22" stroke="#94A3B8" stroke-width="2" opacity="0.6"/>
      <path d="M50 11 L50 59" stroke="#FFFFFF" stroke-width="1.8" opacity="0.85" stroke-linecap="round"/>
      <ellipse cx="50" cy="60" rx="15" ry="3" fill="#A88B5D" opacity="0.4"/>
      <!-- Deep Sturdy Mandibular Root (Points DOWN) -->
      <path d="M37 60 C38 80 44 106 50 112 C56 106 62 80 63 60 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.9"/>
      <ellipse cx="42" cy="45" rx="4" ry="10" fill="url(#specular_${uid})" opacity="0.5"/>
    `;
  }

  function renderLowerFirstPremolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Crown with Sharp Buccal Cusp & Small Lingual Cusp (Points UP) -->
      <path d="M30 62 C26 48 27 30 33 20 Q41 16 50 20 Q59 16 67 20 C73 30 74 48 70 62 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <path d="M38 22 Q50 24 62 22" stroke="#B89B6C" stroke-width="1.2" fill="none"/>
      <ellipse cx="50" cy="62" rx="16" ry="3" fill="#A88B5D" opacity="0.35"/>
      <!-- Single Tapered Root (Points DOWN) -->
      <path d="M37 62 C38 80 44 102 50 108 C56 102 62 80 63 62 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="43" cy="46" rx="4.5" ry="8" fill="url(#specular_${uid})" opacity="0.45"/>
    `;
  }

  function renderLowerSecondPremolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Squarish Crown with Three Cusps in Y Pattern (Points UP) -->
      <path d="M28 62 C25 48 26 30 33 20 Q41 17 50 20 Q59 17 67 20 C74 30 75 48 72 62 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <!-- Y-shaped Occlusal Fissure -->
      <path d="M38 22 Q50 24 62 22 M50 24 L50 32" stroke="#9A7B4F" stroke-width="1.3" fill="none" opacity="0.8"/>
      <ellipse cx="50" cy="62" rx="16" ry="3" fill="#A88B5D" opacity="0.35"/>
      <!-- Single Root (Points DOWN) -->
      <path d="M37 62 C38 80 44 102 50 108 C56 102 62 80 63 62 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="43" cy="46" rx="5" ry="8" fill="url(#specular_${uid})" opacity="0.45"/>
    `;
  }

  function renderLowerFirstMolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Massive 5-Cusp Crown (Points UP) -->
      <path d="M21 64 C17 48 18 28 25 18 Q37 14 50 18 Q63 14 75 18 C82 28 83 48 79 64 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.9"/>
      <!-- 5-Cusp Fissure Grooves (W Pattern) -->
      <path d="M28 22 Q50 26 72 22 M40 24 L36 34 M50 26 L50 38 M60 24 L64 34" stroke="#9A7B4F" stroke-width="1.4" fill="none" opacity="0.85"/>
      <ellipse cx="50" cy="64" rx="24" ry="4" fill="#A88B5D" opacity="0.4"/>
      <!-- Two Massive Divergent Roots: Mesial & Distal (Points DOWN) -->
      <path d="M26 64 C28 80 34 100 38 108 C41 100 43 82 45 64 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <path d="M55 64 C57 82 59 100 62 108 C66 100 72 80 74 64 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="38" cy="48" rx="6" ry="8" fill="url(#specular_${uid})" opacity="0.5"/>
      <ellipse cx="62" cy="48" rx="5" ry="7" fill="url(#specular_${uid})" opacity="0.4"/>
    `;
  }

  function renderLowerSecondMolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Four-Cusp Crown with Symmetrical Cross Groove (Points UP) -->
      <path d="M23 64 C19 48 20 28 27 18 Q38 15 50 18 Q62 15 73 18 C80 28 81 48 77 64 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <!-- Cross (+) Groove Pattern -->
      <path d="M31 22 Q50 25 69 22 M50 18 L50 34" stroke="#9A7B4F" stroke-width="1.4" fill="none" opacity="0.85"/>
      <ellipse cx="50" cy="64" rx="22" ry="3.5" fill="#A88B5D" opacity="0.4"/>
      <!-- Two Parallel Roots (Points DOWN) -->
      <path d="M29 64 C31 80 36 98 40 106 C43 98 44 82 46 64 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <path d="M54 64 C56 82 57 98 60 106 C64 98 69 80 71 64 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="40" cy="48" rx="5" ry="7" fill="url(#specular_${uid})" opacity="0.45"/>
    `;
  }

  function renderLowerThirdMolar(crownGrad, rootGrad, uid) {
    return `
      <!-- Lower Wisdom Tooth Crown (Points UP) -->
      <path d="M25 64 C21 48 22 30 29 20 Q40 17 50 20 Q60 17 71 20 C78 30 79 48 75 64 Z" fill="url(#${crownGrad})" stroke="#C9B693" stroke-width="0.8"/>
      <path d="M33 24 Q50 27 67 24 M44 26 L42 34 M56 26 L58 34" stroke="#9A7B4F" stroke-width="1.2" fill="none" opacity="0.8"/>
      <ellipse cx="50" cy="64" rx="20" ry="3.5" fill="#A88B5D" opacity="0.4"/>
      <!-- Fused or Strongly Distally Inclined Roots (Points DOWN) -->
      <path d="M33 64 C35 80 43 100 50 106 C57 100 65 80 67 64 Z" fill="url(#${rootGrad})" stroke="#B89B6C" stroke-width="0.8"/>
      <ellipse cx="42" cy="48" rx="5" ry="7" fill="url(#specular_${uid})" opacity="0.4"/>
    `;
  }

  // ==========================================
  // IMPLANT ANATOMY BUILDER (Medical Titanium Screw)
  // ==========================================

  function renderImplantAnatomy(isUpper, crownGrad, rootGrad, uid) {
    if (isUpper) {
      return `
        <!-- Titanium Threaded Screw Fixture (Points UP into Maxilla) -->
        <g>
          <path d="M36 55 L38 20 C42 16 58 16 62 20 L64 55 Z" fill="url(#${rootGrad})" stroke="#334155" stroke-width="1"/>
          <!-- Threading Ridges -->
          <line x1="37" y1="26" x2="63" y2="26" stroke="#1E293B" stroke-width="2"/>
          <line x1="37" y1="33" x2="63" y2="33" stroke="#1E293B" stroke-width="2"/>
          <line x1="36" y1="40" x2="64" y2="40" stroke="#1E293B" stroke-width="2"/>
          <line x1="36" y1="47" x2="64" y2="47" stroke="#1E293B" stroke-width="2"/>
          <!-- Transmucosal Abutment Collar -->
          <rect x="34" y="55" width="32" height="6" rx="1.5" fill="#0D9488" stroke="#0F766E" stroke-width="1"/>
        </g>
        <!-- Prosthetic Implant Crown (Points DOWN) -->
        <path d="M26 61 C22 75 24 92 31 104 C40 106 60 106 69 104 C76 92 78 75 74 61 Z" fill="url(#${crownGrad})" stroke="#0F766E" stroke-width="1.2"/>
        <text x="50" y="86" text-anchor="middle" font-size="8" font-family="sans-serif" font-weight="bold" fill="#0F766E">IMPLANT</text>
      `;
    } else {
      return `
        <!-- Prosthetic Implant Crown (Points UP) -->
        <path d="M26 55 C22 41 24 24 31 12 C40 10 60 10 69 12 C76 24 78 41 74 55 Z" fill="url(#${crownGrad})" stroke="#0F766E" stroke-width="1.2"/>
        <text x="50" y="36" text-anchor="middle" font-size="8" font-family="sans-serif" font-weight="bold" fill="#0F766E">IMPLANT</text>
        <!-- Transmucosal Abutment Collar -->
        <rect x="34" y="55" width="32" height="6" rx="1.5" fill="#0D9488" stroke="#0F766E" stroke-width="1"/>
        <!-- Titanium Threaded Screw Fixture (Points DOWN into Mandible) -->
        <g>
          <path d="M36 61 L38 96 C42 100 58 100 62 96 L64 61 Z" fill="url(#${rootGrad})" stroke="#334155" stroke-width="1"/>
          <!-- Threading Ridges -->
          <line x1="36" y1="68" x2="64" y2="68" stroke="#1E293B" stroke-width="2"/>
          <line x1="36" y1="75" x2="64" y2="75" stroke="#1E293B" stroke-width="2"/>
          <line x1="37" y1="82" x2="63" y2="82" stroke="#1E293B" stroke-width="2"/>
          <line x1="37" y1="89" x2="63" y2="89" stroke="#1E293B" stroke-width="2"/>
        </g>
      `;
    }
  }

  return {
    render: renderToothSvg
  };
}));
