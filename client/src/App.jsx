import Chatbot from "./components/Chatbot";

export default function App() {
  return (
    <div>
      <h1 style={{ padding: 16 }}>Your Website</h1>
      <Chatbot backendUrl="/api/ask" />
    </div>
  );
}
