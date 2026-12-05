export interface ScamPreset {
  id: string;
  label: string;
  contextHint: string;
  text: string;
}

export const SCAM_PRESETS: ScamPreset[] = [
  {
    id: 'digital-arrest',
    label: 'Digital Arrest / CBI Call',
    contextHint: 'Fake police video call',
    text: 'This is Inspector Rajesh Verma from CBI Cyber Crime Mumbai. Your Aadhaar number is linked to a FedEx parcel containing illegal passports and drugs. A non-bailable arrest warrant has been issued. Stay on this video call, do not inform any family member, and transfer Rs 45,000 to verify your bank funds within 30 minutes.',
  },
  {
    id: 'bank-kyc',
    label: 'Bank KYC Block SMS',
    contextHint: 'Urgent link trap',
    text: 'Dear SBI Customer, your YONO account and PAN KYC has expired today. Your account will be permanently blocked at 6:00 PM. Update immediately at http://sbi-kyc-verify.bit.ly/update or share the OTP sent to your mobile.',
  },
  {
    id: 'customs-parcel',
    label: 'Customs Parcel Hold',
    contextHint: 'Fake courier duty',
    text: 'FedEx India Alert: Your international parcel #IND88412 is detained by Mumbai Customs due to unpaid clearance fee of Rs 1,950. Pay immediately via UPI customs.clearance@ybl within 2 hours or legal action will be initiated.',
  },
  {
    id: 'job-task',
    label: 'Part-Time Job Offer',
    contextHint: 'Prepaid task scam',
    text: 'Hello! I am HR from Google Maps Review Team. Earn Rs 3,000 to Rs 8,000 daily working from home just by rating hotels and liking videos. Message our Telegram mentor @hr_tasks88 to claim your Rs 500 welcome bonus.',
  },
  {
    id: 'cloned-voice',
    label: 'Cloned Relative Voice',
    contextHint: 'Emergency money ask',
    text: "Mom please help me quickly, my phone battery is dying and I am calling from a friend's number! I had a bike accident near the highway and the hospital is asking for Rs 18,000 deposit right now. Don't call my normal number, just send to UPI amit.friend99@okaxis immediately!",
  },
  {
    id: 'safe-bank',
    label: 'Normal Bank Alert',
    contextHint: 'Legitimate SMS example',
    text: 'Your A/c XX4821 is debited for INR 450.00 on 05-Dec-26 at Swiggy via UPI. Available balance: INR 18,420.50. If not done by you, call 1800-11-2211 or visit your nearest branch.',
  },
];
