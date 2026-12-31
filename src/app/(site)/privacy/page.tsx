import type { Metadata } from "next";
import { PageHead } from "@/components/bits";

export const metadata: Metadata = { title: "Privacy" };
const PARTS = [
  ["What is stored", "Your name, email, mobile number, appointments, the notes you add and your conversations with the assistant. Passwords are stored only in a scrambled form that can't be read back."],
  ["Why", "To manage your visits and answer your questions. Your details aren't sold or used for advertising."],
  ["Who can see it", "You and the clinic's administrators. Other patients can't see your records."],
  ["The assistant", "When AI answers are on, your chat messages are sent to Google's Gemini service, which may use them to improve its products. Email addresses and phone numbers are removed first, and your account details and appointments aren't sent. Please don't type private medical details."],
  ["Cookies", "One cookie keeps you signed in for up to 7 days. There are no tracking cookies."],
  ["Your choices", "Under the Data Privacy Act of 2012 you can ask to see, correct or delete your data. Edit your details or delete your account from your profile."],
];
export default function Privacy() {
  return <div className="mx-auto max-w-2xl"><PageHead title="Privacy notice" /><dl className="panel space-y-5">{PARTS.map(([t, d]) => <div key={t}><dt className="font-display text-lg font-bold">{t}</dt><dd className="max-w-[68ch]">{d}</dd></div>)}</dl></div>;
}
