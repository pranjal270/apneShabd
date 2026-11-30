// The student's details are saved in this browser only. A spoken introduction is processed by the server
// and Sarvam AI to fill the form, and is not stored there.
const KEY = 'apne-shabd-profile';

export const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

/** Board names a question bank entry can use in its "board" field. */
export const boardOptions = (state) => [
  'CBSE',
  'CISCE (ICSE)',
  ...(state ? [`${state} State Board`] : []),
  'NIOS',
  'IB or Cambridge',
  'Other board',
];

export function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    const valid = saved?.name && [8, 9, 10].includes(saved.classNumber) && saved.state && saved.board;
    return valid ? { ...saved, lang: saved.lang === 'en' ? 'en' : 'hi' } : null;
  } catch {
    return null;
  }
}

export function saveProfile(profile) {
  try {
    if (profile) localStorage.setItem(KEY, JSON.stringify(profile));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage may be blocked; details then last until the page closes.
  }
}
