import { useNavigate } from "react-router-dom";

function BackButton({ fallback = "/dashboard" }) {
  const navigate = useNavigate();

  const goBack = () => {
    const historyIndex = window.history.state?.idx;
    navigate(Number.isInteger(historyIndex) && historyIndex > 0 ? -1 : fallback);
  };

  return (
    <button type="button" onClick={goBack} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-cyan-700 hover:text-cyan-800">
      <span aria-hidden="true">←</span> Back
    </button>
  );
}

export default BackButton;
