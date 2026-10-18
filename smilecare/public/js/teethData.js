/**
 * SmileCare Dental EHR — Centralized FDI 32-Tooth Permanent Dentition Master Dataset
 * Standards Compliance: World Dental Federation (FDI 2-Digit Notation ISO 3950)
 * Medical Scope: 32 Permanent Adult Teeth with Anatomical Classifications, Surfacing & Clinical EHR Models
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SmileCareTeeth = factory();
    root.SMILECARE_TEETH_DATA = root.SmileCareTeeth.teeth;
    root.FDI_TOOTH_NAMES = root.SmileCareTeeth.nameMap;
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 1. Centralized Master Data for all 32 Permanent Teeth
  const TEETH_DATA = {
    // ==========================================
    // QUADRANT 1: UPPER RIGHT (MAXILLA) [18 - 11]
    // ==========================================
    18: {
      fdiNumber: 18,
      name: 'Upper Right Third Molar',
      shortName: 'UR 3rd Molar (Wisdom)',
      quadrant: 'Upper Right',
      quadrantCode: 'Q1',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Third Molar',
      category: 'wisdom',
      position: 'Eighth tooth from the midline; posterior terminal tooth of the maxillary arch',
      anatomicalDescription: 'Wisdom tooth with smaller, more rounded crown than first and second molars. Often exhibits 3 or 4 variable cusps with irregular supplemental grooves. Roots are commonly fused, convergent, or distally inclined.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '17–25 years',
      rootsCount: 3,
      typicalPathologies: ['Partial eruption', 'Horizontal/vertical impaction', 'Pericoronitis', 'Posterior plaque retention'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Fully erupted with intact crown architecture, asymptomatic',
        surface: 'full',
        symptoms: 'None reported',
        notes: 'Adequate arch length present; margins clear on probing',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [{ type: 'OPG Panoramic', date: '2026-08-10', notes: 'Normal alveolar bone height, no pericoronal radiolucency' }],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Monitor posterior hygiene during routine cleaning' }
    },
    17: {
      fdiNumber: 17,
      name: 'Upper Right Second Molar',
      shortName: 'UR 2nd Molar',
      quadrant: 'Upper Right',
      quadrantCode: 'Q1',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Second Molar',
      category: 'molar',
      position: 'Seventh tooth from midline; directly anterior to wisdom tooth',
      anatomicalDescription: 'Rhomboidal crown slightly smaller than first molar. Usually has 4 cusps (mesiobuccal, distobuccal, mesiopalatal, distopalatal) with an oblique ridge. Anchored by three roots (two buccal, one palatal) that run more parallel and less divergent than 1st molar.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '12–13 years',
      rootsCount: 3,
      typicalPathologies: ['Occlusal pit and fissure caries', 'Deep groove plaque retention', 'Interproximal caries'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Normal enamel luster, healthy gingival sulcus (<2mm)',
        surface: 'full',
        symptoms: 'None',
        notes: 'Occlusal grooves sound, no sticky fissure points',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Regular fluoride toothpaste application' }
    },
    16: {
      fdiNumber: 16,
      name: 'Upper Right First Molar',
      shortName: 'UR 1st Molar',
      quadrant: 'Upper Right',
      quadrantCode: 'Q1',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'First Molar',
      category: 'molar',
      position: 'Sixth tooth from midline; keystone of maxillary arch & Angle Class I occlusion',
      anatomicalDescription: 'The largest tooth in the upper jaw with a broad rhomboidal crown. Features four prominent functional cusps plus a fifth supplementary Cusp of Carabelli on the mesiopalatal aspect. Anchored by three strong divergent roots (mesiobuccal, distobuccal, and a large palatal root).',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '6–7 years',
      rootsCount: 3,
      typicalPathologies: ['Occlusal caries', 'Restoration marginal breakdown', 'Endodontic pulpitis'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound anatomical crown, stable masticatory function',
        surface: 'full',
        symptoms: 'None',
        notes: 'Well-aligned contact with 15 and 17; no mobility',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [
        {
          procedure: 'Preventive Pit & Fissure Sealant',
          date: '2024-03-12',
          doctor: 'Dr. Arifur Rahman (BMDC-A-48921)',
          materials: 'Resin-based flowable sealant',
          outcome: 'Intact sealant retention, caries prevention confirmed',
          followUp: 'Annual retention check'
        }
      ],
      imaging: [{ type: 'Bitewing X-Ray', date: '2026-08-15', notes: 'Clear interproximal contact zones, intact crestal bone' }],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Maintain interdental brushing at mesial contact' }
    },
    15: {
      fdiNumber: 15,
      name: 'Upper Right Second Premolar',
      shortName: 'UR 2nd Premolar',
      quadrant: 'Upper Right',
      quadrantCode: 'Q1',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Second Premolar',
      category: 'premolar',
      position: 'Fifth tooth from midline; located between 1st premolar and 1st molar',
      anatomicalDescription: 'Bicuspid crown with two cusps of nearly equal height (buccal and palatal), giving it a more rounded occlusal outline than the first premolar. Supported by a single tapered conical root with slight distal tilt.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '10–12 years',
      rootsCount: 1,
      typicalPathologies: ['Cervical abrasion', 'Occlusal caries', 'Interproximal food impaction'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Intact crown and root structures; no abfraction',
        surface: 'full',
        symptoms: 'None',
        notes: 'Healthy marginal gingiva, tight contact with 16',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine hygiene check' }
    },
    14: {
      fdiNumber: 14,
      name: 'Upper Right First Premolar',
      shortName: 'UR 1st Premolar',
      quadrant: 'Upper Right',
      quadrantCode: 'Q1',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'First Premolar',
      category: 'premolar',
      position: 'Fourth tooth from midline; directly behind the canine',
      anatomicalDescription: 'Distinctive bicuspid crown with a pointed buccal cusp and smaller palatal cusp. Notable for a mesial marginal groove crossing onto the root surface. Uniquely has two bifurcated roots (buccal and palatal) in over 60% of cases, providing enhanced anchorage.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '10–11 years',
      rootsCount: 2,
      typicalPathologies: ['Mesial concavity plaque accumulation', 'Cervical abfraction', 'Incomplete cusp fracture'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound bicuspid anatomy, intact mesial groove',
        surface: 'full',
        symptoms: 'None',
        notes: 'Bifurcated root architecture confirmed by routine imaging',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Gentle horizontal flossing to protect mesial concavity' }
    },
    13: {
      fdiNumber: 13,
      name: 'Upper Right Canine',
      shortName: 'UR Canine',
      quadrant: 'Upper Right',
      quadrantCode: 'Q1',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Canine',
      category: 'canine',
      position: 'Third tooth from midline; corner of maxillary arch (canine eminence)',
      anatomicalDescription: 'Cornerstone of the dental arch with a powerful spear-shaped single cusp and pronounced labial ridge. Possesses the longest and thickest root in the human dentition, creating the prominent canine eminence on the maxilla and providing crucial canine guidance during lateral excursive movements.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '11–12 years',
      rootsCount: 1,
      typicalPathologies: ['Canine guidance attrition/wear facets', 'Cervical gingival recession', 'Impacted palatal eruption during development'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Pointed cusp with intact canine guidance slope; excellent periodontal support',
        surface: 'full',
        symptoms: 'None',
        notes: 'Strong canine eminence; zero mobility',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Monitor functional wear facets annually' }
    },
    12: {
      fdiNumber: 12,
      name: 'Upper Right Lateral Incisor',
      shortName: 'UR Lateral Incisor',
      quadrant: 'Upper Right',
      quadrantCode: 'Q1',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Lateral Incisor',
      category: 'incisor',
      position: 'Second tooth from midline; between central incisor and canine',
      anatomicalDescription: 'Chisel-shaped crown smaller and more delicate than central incisor, with a rounded disto-incisal angle and distinct lingual fossa with cingulum. Supported by a slender single root that frequently curves slightly distally near the apex. Shows the highest incidence of crown variation (peg laterals) after third molars.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '8–9 years',
      rootsCount: 1,
      typicalPathologies: ['Lingual pit caries (Dens invaginatus / talons cusp)', 'Peg-shaped lateral microdontia', 'Congenital absence'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Fully formed symmetrical crown, sound incisal edge',
        surface: 'full',
        symptoms: 'None',
        notes: 'Lingual pit sealed and sound',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine check' }
    },
    11: {
      fdiNumber: 11,
      name: 'Upper Right Central Incisor',
      shortName: 'UR Central Incisor',
      quadrant: 'Upper Right',
      quadrantCode: 'Q1',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Central Incisor',
      category: 'incisor',
      position: 'First tooth from midline; immediately right of facial midline',
      anatomicalDescription: 'Most prominent anterior tooth in the smile line. Broad, flat trapezoidal crown with a straight incisal edge, sharp 90° mesio-incisal angle, and slightly rounded disto-incisal angle. Supported by a single stout, conical root that tapers to a rounded apex.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '7–8 years',
      rootsCount: 1,
      typicalPathologies: ['Anterior trauma/fractures (Ellis Class I-III)', 'Incisal edge chipping', 'Aesthetic discoloration'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Aesthetic ivory enamel with clear incisal translucency; no microfractures',
        surface: 'full',
        symptoms: 'None',
        notes: 'Symmetrical alignment across facial midline; healthy gingival zenith',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Wear mouthguard during contact sports' }
    },

    // ==========================================
    // QUADRANT 2: UPPER LEFT (MAXILLA) [21 - 28]
    // ==========================================
    21: {
      fdiNumber: 21,
      name: 'Upper Left Central Incisor',
      shortName: 'UL Central Incisor',
      quadrant: 'Upper Left',
      quadrantCode: 'Q2',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Central Incisor',
      category: 'incisor',
      position: 'First tooth from midline; immediately left of facial midline',
      anatomicalDescription: 'Symmetrical partner to tooth 11 across the maxillary midline. Broad chisel-like crown with straight incisal edge and smooth labial surface with developmental grooves. Anchored by a single straight conical root.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '7–8 years',
      rootsCount: 1,
      typicalPathologies: ['Sports trauma/luxation', 'Enamel micro-cracks', 'Incisal wear'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Symmetrical with 11, sound incisal edge, intact pulp vitality',
        surface: 'full',
        symptoms: 'None',
        notes: 'Good shade match (VITA A2); healthy periodontal tissue',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Annual aesthetic & vitality check' }
    },
    22: {
      fdiNumber: 22,
      name: 'Upper Left Lateral Incisor',
      shortName: 'UL Lateral Incisor',
      quadrant: 'Upper Left',
      quadrantCode: 'Q2',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Lateral Incisor',
      category: 'incisor',
      position: 'Second tooth from midline; between central incisor and canine',
      anatomicalDescription: 'Delicate chisel-shaped crown with rounded distal angle and prominent lingual cingulum. Supported by a slender single root tapering gracefully with a slight distal bend.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '8–9 years',
      rootsCount: 1,
      typicalPathologies: ['Lingual groove plaque retention', 'Interproximal caries', 'Ectopic eruption'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound enamel, tight interproximal contact with 21 and 23',
        surface: 'full',
        symptoms: 'None',
        notes: 'No lingual invagination detected on explorer examination',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine hygiene maintenance' }
    },
    23: {
      fdiNumber: 23,
      name: 'Upper Left Canine',
      shortName: 'UL Canine',
      quadrant: 'Upper Left',
      quadrantCode: 'Q2',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Canine',
      category: 'canine',
      position: 'Third tooth from midline; corner of left maxillary arch',
      anatomicalDescription: 'Powerful conical crown with single pointed cusp and prominent labial ridge. Longest root in quadrant 2 anchoring the left canine eminence, discluding posterior teeth during left lateral jaw excursions.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '11–12 years',
      rootsCount: 1,
      typicalPathologies: ['Canine disclusion attrition', 'Abfraction', 'Gingival recession'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Intact pointed cusp tip; robust left canine guidance',
        surface: 'full',
        symptoms: 'None',
        notes: 'Firm periodontal attachment; sulcus depth 1.5mm',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Monitor canine guidance stability' }
    },
    24: {
      fdiNumber: 24,
      name: 'Upper Left First Premolar',
      shortName: 'UL 1st Premolar',
      quadrant: 'Upper Left',
      quadrantCode: 'Q2',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'First Premolar',
      category: 'premolar',
      position: 'Fourth tooth from midline; directly behind left canine',
      anatomicalDescription: 'Bicuspid crown with larger buccal and smaller palatal cusp. Characterized by deep mesial developmental depression and bifurcated double roots (buccal and palatal), providing superior resistance to shearing chewing forces.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '10–11 years',
      rootsCount: 2,
      typicalPathologies: ['Mesial groove caries', 'Cusp fracture under heavy occlusal load', 'Cervical notch'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound occlusal anatomy with intact marginal ridges',
        surface: 'full',
        symptoms: 'None',
        notes: 'Bifurcated root architecture; healthy interdental papillae',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Floss daily with curved technique' }
    },
    25: {
      fdiNumber: 25,
      name: 'Upper Left Second Premolar',
      shortName: 'UL 2nd Premolar',
      quadrant: 'Upper Left',
      quadrantCode: 'Q2',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Second Premolar',
      category: 'premolar',
      position: 'Fifth tooth from midline; between 1st premolar and 1st molar',
      anatomicalDescription: 'Rounded bicuspid crown with buccal and palatal cusps of nearly identical dimension. Supported by a single robust tapered root.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '10–12 years',
      rootsCount: 1,
      typicalPathologies: ['Occlusal fissure caries', 'Interproximal food packing', 'Cervical sensitivity'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Healthy enamel; sound occlusal pit and fissures',
        surface: 'full',
        symptoms: 'None',
        notes: 'Tight contact with 24 and 26',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine examination' }
    },
    26: {
      fdiNumber: 26,
      name: 'Upper Left First Molar',
      shortName: 'UL 1st Molar',
      quadrant: 'Upper Left',
      quadrantCode: 'Q2',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'First Molar',
      category: 'molar',
      position: 'Sixth tooth from midline; primary masticatory center of left maxilla',
      anatomicalDescription: 'Large rhomboidal crown with four well-defined cusps connected by an oblique ridge, often bearing the Cusp of Carabelli. Anchored by three strong, divergent roots (mesiobuccal, distobuccal, and palatal) capable of absorbing high bite pressures.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '6–7 years',
      rootsCount: 3,
      typicalPathologies: ['Deep fissure caries', 'Pulp exposure', 'Furcation involvement in periodontal disease'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound crown, solid occlusal stop in centric occlusion',
        surface: 'full',
        symptoms: 'None',
        notes: 'Palatal root well anchored; sulcus healthy throughout',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Fluoride varnish at biannual cleaning' }
    },
    27: {
      fdiNumber: 27,
      name: 'Upper Left Second Molar',
      shortName: 'UL 2nd Molar',
      quadrant: 'Upper Left',
      quadrantCode: 'Q2',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Second Molar',
      category: 'molar',
      position: 'Seventh tooth from midline; directly anterior to wisdom tooth',
      anatomicalDescription: 'Four-cusped rhomboidal crown slightly more compact than 26. Three roots run closer together with less divergence, slightly inclined distally.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '12–13 years',
      rootsCount: 3,
      typicalPathologies: ['Distal plaque retention', 'Occlusal decay', 'Buccal pit caries'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Normal anatomical structure; no active disease',
        surface: 'full',
        symptoms: 'None',
        notes: 'Good hygiene accessible; healthy gingival margin',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine check' }
    },
    28: {
      fdiNumber: 28,
      name: 'Upper Left Third Molar',
      shortName: 'UL 3rd Molar (Wisdom)',
      quadrant: 'Upper Left',
      quadrantCode: 'Q2',
      jaw: 'Maxilla',
      jawType: 'upper',
      toothType: 'Third Molar',
      category: 'wisdom',
      position: 'Eighth tooth from midline; distal terminus of left maxillary arch',
      anatomicalDescription: 'Wisdom tooth displaying natural anatomical variation in crown and root morphology. Usually 3 cusps (heart-shaped) or 4 cusps. Roots are often fused into a tapered conical mass.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '17–25 years',
      rootsCount: 3,
      typicalPathologies: ['Buccal displacement', 'Impaction', 'Cheek biting', 'Difficulty in posterior hygiene'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Erupted, functional alignment with opposing 38',
        surface: 'full',
        symptoms: 'None',
        notes: 'No soft tissue impingement on left buccal mucosa',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Use angled slim-head toothbrush for posterior reach' }
    },

    // ==========================================
    // QUADRANT 3: LOWER LEFT (MANDIBLE) [31 - 38]
    // ==========================================
    31: {
      fdiNumber: 31,
      name: 'Lower Left Central Incisor',
      shortName: 'LL Central Incisor',
      quadrant: 'Lower Left',
      quadrantCode: 'Q3',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Central Incisor',
      category: 'incisor',
      position: 'First tooth from midline; immediately left of mandibular midline',
      anatomicalDescription: 'Smallest tooth in the permanent human dentition. Highly symmetrical chisel crown with a straight incisal edge and bilateral developmental depressions on its single slender, laterally compressed root extending into the mandible.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '6–7 years',
      rootsCount: 1,
      typicalPathologies: ['Lingual salivary calculus accumulation', 'Incisal crowding', 'Periodontal bone loss'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Intact incisal edge; zero mobility',
        surface: 'full',
        symptoms: 'None',
        notes: 'Lingual surface free of supragingival calculus; healthy gingiva',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Scale and polish twice yearly' }
    },
    32: {
      fdiNumber: 32,
      name: 'Lower Left Lateral Incisor',
      shortName: 'LL Lateral Incisor',
      quadrant: 'Lower Left',
      quadrantCode: 'Q3',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Lateral Incisor',
      category: 'incisor',
      position: 'Second tooth from midline; between central incisor and canine',
      anatomicalDescription: 'Slightly wider crown than the central incisor, with the incisal edge slanting downward distally to conform to the curvature of the dental arch. Single straight root extending downward into alveolar bone.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '7–8 years',
      rootsCount: 1,
      typicalPathologies: ['Lingual calculus deposition', 'Crowding overlap', 'Cervical recession'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Normal anatomical form, tight contact with 31 and 33',
        surface: 'full',
        symptoms: 'None',
        notes: 'Sulcus depth 1.5mm; healthy pink gingiva',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine flossing' }
    },
    33: {
      fdiNumber: 33,
      name: 'Lower Left Canine',
      shortName: 'LL Canine',
      quadrant: 'Lower Left',
      quadrantCode: 'Q3',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Canine',
      category: 'canine',
      position: 'Third tooth from midline; corner of left mandibular arch',
      anatomicalDescription: 'Tall, slender crown with pointed cusp and smooth labial curvature. Long, single, powerful root extending deeply into the mandible, providing stability and guiding anterior lateral movements.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '9–10 years',
      rootsCount: 1,
      typicalPathologies: ['Labial cervical abrasion', 'Attrition facet on cusp tip', 'Recession from vigorous brushing'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Pointed cusp with clear canine rise during left excursion',
        surface: 'full',
        symptoms: 'None',
        notes: 'Strong cortical bone support; zero mobility',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Use soft-bristle toothbrush to protect cervical margin' }
    },
    34: {
      fdiNumber: 34,
      name: 'Lower Left First Premolar',
      shortName: 'LL 1st Premolar',
      quadrant: 'Lower Left',
      quadrantCode: 'Q3',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'First Premolar',
      category: 'premolar',
      position: 'Fourth tooth from midline; directly behind left canine',
      anatomicalDescription: 'Transitional tooth featuring a prominent, sharp buccal cusp and a very small, non-functioning lingual cusp. Supported by a single tapered conical root extending downward into the mandible.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '10–12 years',
      rootsCount: 1,
      typicalPathologies: ['Occlusal pit caries in mesial/distal fossae', 'Cervical abfraction', 'Mental foramen proximity'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound occlusal anatomy with intact transverse ridge',
        surface: 'full',
        symptoms: 'None',
        notes: 'Normal relationship to adjacent teeth',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine check' }
    },
    35: {
      fdiNumber: 35,
      name: 'Lower Left Second Premolar',
      shortName: 'LL 2nd Premolar',
      quadrant: 'Lower Left',
      quadrantCode: 'Q3',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Second Premolar',
      category: 'premolar',
      position: 'Fifth tooth from midline; between 1st premolar and 1st molar',
      anatomicalDescription: 'Squarish occlusal outline frequently presenting with three cusps (one large buccal, two lingual: mesiolingual and distolingual) in a Y-groove pattern. Single, strong, conical root pointing downward.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '11–12 years',
      rootsCount: 1,
      typicalPathologies: ['Y-groove occlusal decay', 'Interproximal caries', 'Congenitally missing in orthodontic patients'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Well-formed three-cusp morphology with intact occlusal grooves',
        surface: 'full',
        symptoms: 'None',
        notes: 'Tight contact with 34 and 36',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Maintain regular interdental hygiene' }
    },
    36: {
      fdiNumber: 36,
      name: 'Lower Left First Molar',
      shortName: 'LL 1st Molar',
      quadrant: 'Lower Left',
      quadrantCode: 'Q3',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'First Molar',
      category: 'molar',
      position: 'Sixth tooth from midline; primary masticatory anchor of left mandible',
      anatomicalDescription: 'Largest tooth in the mandibular arch with a wide rectangular crown displaying five functional cusps (mesiobuccal, distobuccal, distal, mesiolingual, distolingual). Firmly anchored by two broad, curved, divergent roots (mesial with two root canals, distal with one or two).',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '6–7 years',
      rootsCount: 2,
      typicalPathologies: ['Severe occlusal caries', 'Buccal pit decay', 'Endodontic pathology requiring RCT', 'Cracked tooth syndrome'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Broad 5-cusp occlusal surface, stable Class I intercuspation',
        surface: 'full',
        symptoms: 'None',
        notes: 'Gingival margins healthy, furcation closed (Grade 0)',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [
        {
          procedure: 'Occlusal Composite Restoration',
          date: '2023-11-20',
          doctor: 'Dr. Tanvir Ahmed (BMDC-A-32104)',
          materials: 'Nano-hybrid composite resin (Filtek Supreme A2)',
          outcome: 'Fully functional, smooth margins, zero microleakage',
          followUp: 'Check restoration margin at recall'
        }
      ],
      imaging: [{ type: 'Periapical X-Ray', date: '2025-05-10', notes: 'Normal periapical lamina dura, no radiolucency' }],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Biannual bitewing check for marginal integrity' }
    },
    37: {
      fdiNumber: 37,
      name: 'Lower Left Second Molar',
      shortName: 'LL 2nd Molar',
      quadrant: 'Lower Left',
      quadrantCode: 'Q3',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Second Molar',
      category: 'molar',
      position: 'Seventh tooth from midline; between 1st molar and wisdom tooth',
      anatomicalDescription: 'Distinctive rectangular crown with four symmetrical cusps divided by a cross-shaped occlusal fissure groove (+ pattern). Supported by two broad roots that run nearly parallel and curve slightly toward the distal.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '11–13 years',
      rootsCount: 2,
      typicalPathologies: ['Cross-groove occlusal caries', 'Buccal groove caries', 'Posterior food impaction'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Intact 4-cusp cross anatomy, sound enamel',
        surface: 'full',
        symptoms: 'None',
        notes: 'Normal occlusion with opposing upper second molar',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine hygiene check' }
    },
    38: {
      fdiNumber: 38,
      name: 'Lower Left Third Molar',
      shortName: 'LL 3rd Molar (Wisdom)',
      quadrant: 'Lower Left',
      quadrantCode: 'Q3',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Third Molar',
      category: 'wisdom',
      position: 'Eighth tooth from midline; distal terminus of left mandibular arch',
      anatomicalDescription: 'Lower wisdom tooth with multi-cusped rounded crown (4-5 cusps) and wrinkled occlusal surface. Roots are frequently curved distally or fused into a solid conical root, situated in close anatomical proximity to the inferior alveolar nerve canal.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '17–25 years',
      rootsCount: 2,
      typicalPathologies: ['Mesioangular impaction', 'Pericoronitis under operculum', 'Root resorption of 37', 'Caries due to cleaning difficulty'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Fully erupted, clean operculum, no pericoronal inflammation',
        surface: 'full',
        symptoms: 'None',
        notes: 'Good alignment in dental arch; inferior alveolar nerve at safe distance',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [{ type: 'OPG Panoramic', date: '2026-08-10', notes: 'Root apices clear of mandibular canal' }],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Warm saline rinses if food collects distally' }
    },

    // ==========================================
    // QUADRANT 4: LOWER RIGHT (MANDIBLE) [41 - 48]
    // ==========================================
    41: {
      fdiNumber: 41,
      name: 'Lower Right Central Incisor',
      shortName: 'LR Central Incisor',
      quadrant: 'Lower Right',
      quadrantCode: 'Q4',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Central Incisor',
      category: 'incisor',
      position: 'First tooth from midline; immediately right of mandibular midline',
      anatomicalDescription: 'Symmetrical partner to tooth 31 across the mandibular midline. Delicate chisel-shaped incisal edge and smooth labial contour. Single slender root extending downward into the anterior alveolar process.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '6–7 years',
      rootsCount: 1,
      typicalPathologies: ['Sublingual salivary calculus', 'Lower anterior crowding', 'Recession'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sharp incisal edge; healthy periodontal attachment',
        surface: 'full',
        symptoms: 'None',
        notes: 'Alignment centered with maxillary central incisors',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Regular ultrasonic scaling' }
    },
    42: {
      fdiNumber: 42,
      name: 'Lower Right Lateral Incisor',
      shortName: 'LR Lateral Incisor',
      quadrant: 'Lower Right',
      quadrantCode: 'Q4',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Lateral Incisor',
      category: 'incisor',
      position: 'Second tooth from midline; between central incisor and canine',
      anatomicalDescription: 'Slightly broader than 41, with incisal edge angled slightly downward to accommodate arch curvature. Supported by a single tapered root with mesial and distal longitudinal furrows.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '7–8 years',
      rootsCount: 1,
      typicalPathologies: ['Lingual calculus', 'Incisal wear', 'Interproximal staining'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Intact crown enamel, stable periodontal pocket depth 1mm',
        surface: 'full',
        symptoms: 'None',
        notes: 'Good contact points with 41 and 43',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine hygiene check' }
    },
    43: {
      fdiNumber: 43,
      name: 'Lower Right Canine',
      shortName: 'LR Canine',
      quadrant: 'Lower Right',
      quadrantCode: 'Q4',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Canine',
      category: 'canine',
      position: 'Third tooth from midline; corner of right mandibular arch',
      anatomicalDescription: 'Slender, spear-shaped crown with pointed cusp tip and smooth convex labial surface. Anchored by a long, sturdy root extending downward into the right mandible, establishing right canine guidance.',
      chewingSurfaceType: 'incisal',
      surfaces: ['I', 'M', 'D', 'B', 'L'],
      eruptionAge: '9–10 years',
      rootsCount: 1,
      typicalPathologies: ['Incisal cusp wear facets', 'Cervical abfraction/toothbrush notch', 'Gingival clefting'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Pointed cusp with intact canine guidance in right lateral excursion',
        surface: 'full',
        symptoms: 'None',
        notes: 'No mobility; periodontal tissues healthy',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Monitor guidance angle during annual visits' }
    },
    44: {
      fdiNumber: 44,
      name: 'Lower Right First Premolar',
      shortName: 'LR 1st Premolar',
      quadrant: 'Lower Right',
      quadrantCode: 'Q4',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'First Premolar',
      category: 'premolar',
      position: 'Fourth tooth from midline; directly behind right canine',
      anatomicalDescription: 'Distinctive bicuspid with sharp, high buccal cusp and rudimentary, tiny lingual cusp. Features a prominent transverse ridge separating mesial and distal occlusal fossae. Single tapered root pointing downward.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '10–12 years',
      rootsCount: 1,
      typicalPathologies: ['Fossa decay', 'Cervical sensitivity', 'Micro-fractures'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound occlusal anatomy with intact transverse ridge',
        surface: 'full',
        symptoms: 'None',
        notes: 'Healthy sulcus, tight contact with 43',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine check' }
    },
    45: {
      fdiNumber: 45,
      name: 'Lower Right Second Premolar',
      shortName: 'LR 2nd Premolar',
      quadrant: 'Lower Right',
      quadrantCode: 'Q4',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Second Premolar',
      category: 'premolar',
      position: 'Fifth tooth from midline; between 1st premolar and 1st molar',
      anatomicalDescription: 'Substantial crown with square occlusal table, typically possessing three cusps (one large buccal, two lingual) with a Y-shaped occlusal groove. Supported by a strong, single conical root.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '11–12 years',
      rootsCount: 1,
      typicalPathologies: ['Deep Y-fissure caries', 'Interproximal decay', 'Food entrapment'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound occlusal fissure, healthy marginal bone height',
        surface: 'full',
        symptoms: 'None',
        notes: 'Normal occlusion with opposing upper premolars',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Daily flossing' }
    },
    46: {
      fdiNumber: 46,
      name: 'Lower Right First Molar',
      shortName: 'LR 1st Molar',
      quadrant: 'Lower Right',
      quadrantCode: 'Q4',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'First Molar',
      category: 'molar',
      position: 'Sixth tooth from midline; cornerstone of right mandibular mastication',
      anatomicalDescription: 'The largest and strongest tooth in the lower arch. Broad pentagonal crown with five well-developed functional cusps (mesiobuccal, distobuccal, distal, mesiolingual, distolingual). Supported by two massive, divergent roots (mesial and distal) with broad flat surfaces providing immense stability.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '6–7 years',
      rootsCount: 2,
      typicalPathologies: ['Extensive occlusal caries', 'Pulpitis/endodontic necrosis', 'Cracked tooth under heavy bite forces'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Well-formed 5-cusp crown; sound enamel and healthy furcation',
        surface: 'full',
        symptoms: 'None',
        notes: 'Stable Class I intercuspation with tooth 16',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [{ type: 'Bitewing X-Ray', date: '2026-08-15', notes: 'Clear interproximal contact, intact crestal lamina dura' }],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Biannual bitewings to verify interproximal margins' }
    },
    47: {
      fdiNumber: 47,
      name: 'Lower Right Second Molar',
      shortName: 'LR 2nd Molar',
      quadrant: 'Lower Right',
      quadrantCode: 'Q4',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Second Molar',
      category: 'molar',
      position: 'Seventh tooth from midline; directly anterior to wisdom tooth',
      anatomicalDescription: 'Symmetrical four-cusp crown with a classic cross-shaped (+ pattern) central groove. Supported by two broad roots extending downward into the mandible that run closer together than those of 46.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '11–13 years',
      rootsCount: 2,
      typicalPathologies: ['Cross-groove caries', 'Buccal pit decay', 'Marginal bone loss'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Sound 4-cusp anatomy; no active caries or cavitation',
        surface: 'full',
        symptoms: 'None',
        notes: 'Gingiva healthy, sulcus depth 1.5mm',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Routine examination' }
    },
    48: {
      fdiNumber: 48,
      name: 'Lower Right Third Molar',
      shortName: 'LR 3rd Molar (Wisdom)',
      quadrant: 'Lower Right',
      quadrantCode: 'Q4',
      jaw: 'Mandible',
      jawType: 'lower',
      toothType: 'Third Molar',
      category: 'wisdom',
      position: 'Eighth tooth from midline; posterior terminal tooth of right mandible',
      anatomicalDescription: 'Wisdom tooth with 4 to 5 rounded cusps and irregular fissure morphology. Roots are often fused or curved distally into a conical structure, situated in close vicinity to the mandibular canal carrying the inferior alveolar nerve.',
      chewingSurfaceType: 'occlusal',
      surfaces: ['O', 'M', 'D', 'B', 'L'],
      eruptionAge: '17–25 years',
      rootsCount: 2,
      typicalPathologies: ['Partial eruption/impaction', 'Pericoronitis', 'Food stagnation', 'Decay on distal of 47'],
      clinicalFindings: {
        condition: 'healthy',
        diagnosis: 'Fully erupted with functional vertical alignment',
        surface: 'full',
        symptoms: 'None',
        notes: 'Operculum resolved; no soft tissue tenderness',
        assessedAt: '2026-10-18'
      },
      treatmentHistory: [],
      imaging: [{ type: 'OPG Panoramic', date: '2026-08-10', notes: 'Complete root formation, safe distance from IAN canal' }],
      patientRecord: { nextReview: '2027-02-18', recommendation: 'Check operculum hygiene at routine visits' }
    }
  };

  // 2. Anatomical Ordering Sequences (Clinical FDI convention)
  const UPPER_JAW_ORDER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
  const LOWER_JAW_ORDER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

  const QUADRANT_1 = [18, 17, 16, 15, 14, 13, 12, 11]; // Upper Right
  const QUADRANT_2 = [21, 22, 23, 24, 25, 26, 27, 28]; // Upper Left
  const QUADRANT_3 = [31, 32, 33, 34, 35, 36, 37, 38]; // Lower Left (viewer right)
  const QUADRANT_4 = [48, 47, 46, 45, 44, 43, 42, 41]; // Lower Right (viewer left)

  // 3. Name Map for fast lookup
  const NAME_MAP = {};
  Object.keys(TEETH_DATA).forEach(fdi => {
    NAME_MAP[fdi] = TEETH_DATA[fdi].name;
  });

  // 4. Primary (Deciduous) teeth mapping to anatomical templates
  const PRIMARY_MAP = {
    51: 11, 52: 12, 53: 13, 54: 14, 55: 16,
    61: 21, 62: 22, 63: 23, 64: 24, 65: 26,
    71: 31, 72: 32, 73: 33, 74: 34, 75: 36,
    81: 41, 82: 42, 83: 43, 84: 44, 85: 46
  };

  // 5. Public API
  return {
    teeth: TEETH_DATA,
    nameMap: NAME_MAP,
    upperOrder: UPPER_JAW_ORDER,
    lowerOrder: LOWER_JAW_ORDER,
    q1: QUADRANT_1,
    q2: QUADRANT_2,
    q3: QUADRANT_3,
    q4: QUADRANT_4,
    primaryMap: PRIMARY_MAP,

    getTooth: function (fdi) {
      const num = parseInt(fdi, 10);
      if (TEETH_DATA[num]) return TEETH_DATA[num];
      if (PRIMARY_MAP[num]) {
        const template = TEETH_DATA[PRIMARY_MAP[num]];
        return {
          ...template,
          fdiNumber: num,
          name: `Deciduous ${template.name.replace(/^Upper /, 'Primary Maxillary ').replace(/^Lower /, 'Primary Mandibular ')}`,
          shortName: `Primary #${num}`
        };
      }
      return null;
    },

    isUpper: function (fdi) {
      const num = parseInt(fdi, 10);
      return (num >= 11 && num <= 28) || (num >= 51 && num <= 65);
    },

    isLower: function (fdi) {
      const num = parseInt(fdi, 10);
      return (num >= 31 && num <= 48) || (num >= 71 && num <= 85);
    },

    getChewingSurfaceName: function (fdi) {
      const tooth = this.getTooth(fdi);
      if (!tooth) return 'Occlusal';
      return tooth.chewingSurfaceType === 'incisal' ? 'Incisal (I)' : 'Occlusal (O)';
    },

    search: function (query, statusFilter) {
      const q = (query || '').trim().toLowerCase();
      const status = (statusFilter || 'all').toLowerCase();
      const results = [];

      [...UPPER_JAW_ORDER, ...LOWER_JAW_ORDER].forEach(num => {
        const t = TEETH_DATA[num];
        if (!t) return;

        // Query matching: matches FDI number or tooth name or category or quadrant
        const matchesQuery = !q ||
          t.fdiNumber.toString().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.toothType.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.quadrant.toLowerCase().includes(q);

        // Status matching
        const currentCond = (t.clinicalFindings && t.clinicalFindings.condition) || 'healthy';
        const matchesStatus = (status === 'all') || (currentCond.toLowerCase() === status);

        if (matchesQuery && matchesStatus) {
          results.push(t);
        }
      });

      return results;
    }
  };
}));
