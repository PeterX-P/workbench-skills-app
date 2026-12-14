import { APP_NAME } from "@/lib/constants";
export const metadata = { title: "Privacy" };
export default function Privacy() {
  return (
    <div className="container prose">
      <h1>Privacy</h1>
      <ul>
        <li>{APP_NAME} is free. We never sell your data.</li>
        <li>Your scores are private. Nobody sees them unless you turn on a shareable score card.</li>
        <li>Your public profile shows your name, discipline, bio, contributions, lessons mastered, streak and score improvement. There are no public score leaderboards.</li>
        <li>Test answers are logged (question, correct or not, time taken, date) to recalibrate question difficulty.</li>
        <li>If you take the test without an account, your answers stay in your browser for up to 7 days.</li>
        <li>You can delete your account and all your data at any time from your profile.</li>
      </ul>
    </div>
  );
}
