import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <section className="section not-found-page">
      <p className="eyebrow">404 · PAGE NOT FOUND</p>
      <h1>This page is not available.</h1>
      <p>The address may have changed or the page may no longer exist.</p>
      <Link className="btn btn-dark" to="/">Back to home <span>→</span></Link>
    </section>
  );
}
