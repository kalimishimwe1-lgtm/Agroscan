// The 30 districts of Rwanda with approximate centre points [lat, lon]. Positions are approximate and only used to draw the outbreak map.
export const DISTRICTS={
 Gasabo:[-1.89,30.14],Kicukiro:[-2.00,30.10],Nyarugenge:[-1.95,30.05],
 Gisagara:[-2.60,29.84],Huye:[-2.60,29.74],Kamonyi:[-2.02,29.90],Muhanga:[-2.08,29.75],Nyamagabe:[-2.47,29.40],Nyanza:[-2.35,29.75],Nyaruguru:[-2.70,29.45],Ruhango:[-2.22,29.78],
 Karongi:[-2.10,29.35],Ngororero:[-1.87,29.60],Nyabihu:[-1.70,29.45],Nyamasheke:[-2.35,29.10],Rubavu:[-1.68,29.30],Rusizi:[-2.55,28.95],Rutsiro:[-1.95,29.35],
 Burera:[-1.45,29.85],Gakenke:[-1.70,29.80],Gicumbi:[-1.58,30.07],Musanze:[-1.50,29.63],Rulindo:[-1.75,29.97],
 Bugesera:[-2.25,30.15],Gatsibo:[-1.60,30.40],Kayonza:[-1.88,30.60],Kirehe:[-2.25,30.70],Ngoma:[-2.17,30.50],Nyagatare:[-1.30,30.33],Rwamagana:[-1.95,30.43]};
export const DISTRICT_NAMES=Object.keys(DISTRICTS);
export const districtOf=v=>{const x=String(v||'').trim().toLowerCase();return DISTRICT_NAMES.find(d=>d.toLowerCase()===x)||null};
