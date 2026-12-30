import { useNavigate } from "react-router-dom";
import AuthDialog from "../../components/AuthDialog.jsx";
import useAuth from "../../hooks/useAuth.js";

export default function Register() {
  const navigate = useNavigate();
  const { login } = useAuth();

  return (
    <AuthDialog
      open
      mode="register"
      onModeChange={mode => navigate(mode === "register" ? "/register" : "/login")}
      onSuccess={authenticatedUser => {
        login(authenticatedUser);
        navigate("/");
      }}
      onClose={() => navigate("/")}
    />
  );
}
