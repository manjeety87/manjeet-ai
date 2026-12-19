import Link from "next/link";

export default function NotFound() {
  return (
    <main className="lost">
      <h1>Ye page nahi mila</h1>
      <p>Link galat hai ya page hat gaya. Chat yahan hai:</p>
      <Link href="/" className="btn-primary press">
        Chat kholo
      </Link>
    </main>
  );
}
