import { useParams, useSearchParams } from "react-router-dom";
import WebsitePage from "../WebsitePage.jsx";

export default function PropertyDetailsPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  return <WebsitePage page="property" propertyId={id || searchParams.get("id")} />;
}
