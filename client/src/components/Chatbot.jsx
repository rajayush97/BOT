import React, { useEffect, useRef, useState } from "react";

export default function Chatbot({ backendUrl = "http://localhost:8000/ask" }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([
    { who: "bot", text: "Hi! Ask me anything about accounts, billing, or support." }
  ]);
  const [q, setQ] = useState("");
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, open]);

  async function ask(textRaw) {
    const text = (textRaw ?? q).trim();
    if (!text) return;
    setMsgs(m => [...m, { who: "me", text }]);
    setQ("");
    try {
      const res = await fetch(backendUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: text, top_k: 5 })
      });
      const data = await res.json();
      if (data.answer) {
        setMsgs(m => [...m, { who: "bot", text: data.answer }]);
        if (data.suggestions?.length) setMsgs(m => [...m, { who: "bot", suggestions: data.suggestions }]);
      } else if (data.message) {
        setMsgs(m => [...m, { who: "bot", text: data.message }]);
        if (data.suggestions?.length) setMsgs(m => [...m, { who: "bot", suggestions: data.suggestions }]);
      } else {
        setMsgs(m => [...m, { who: "bot", text: "Sorry, I couldn't process that." }]);
      }
    } catch {
      setMsgs(m => [...m, { who: "bot", text: "Network error. Please try again." }]);
    }
  }

  const fab = { position:"fixed", right:18, bottom:18, width:56, height:56, borderRadius:"50%",
    background:"#4f46e5", color:"#fff", border:"none", fontSize:28, boxShadow:"0 10px 20px rgba(0,0,0,.15)", cursor:"pointer", zIndex:9999 };
  const panel = { position:"fixed", right:18, bottom:86, width:360, maxWidth:"92vw", height:520, maxHeight:"70vh",
    background:"#fff", border:"1px solid #e5e7eb", borderRadius:16, display:open?"flex":"none", flexDirection:"column",
    boxShadow:"0 18px 40px rgba(0,0,0,.18)", zIndex:9999 };
  const bubble = me => ({ margin:"8px 0", padding:"10px 12px", borderRadius:14, lineHeight:1.35, maxWidth:"85%",
    background:me?"#4f46e5":"#f3f4f6", color:me?"#fff":"#111", marginLeft:me?"auto":0,
    borderBottomRightRadius:me?6:14, borderBottomLeftRadius:me?14:6 });
  const pill = { display:"inline-block", background:"#eef2ff", color:"#3730a3",
    padding:"6px 10px", margin:"4px 6px 0 0", borderRadius:999, cursor:"pointer" };

  return (
    <>
      <button onClick={() => setOpen(o=>!o)} style={fab} aria-label="Open chat">💬</button>
      <div style={panel}>
        <div style={{ padding:"12px 14px", borderBottom:"1px solid #e5e7eb", fontWeight:600, color:"#4f46e5" }}>
          Help • FAQ Bot
        </div>
        <div style={{ flex:1, overflow:"auto", padding:12 }}>
          {msgs.map((m,i)=>(
            <div key={i} style={bubble(m.who==="me")}>
              {m.text}
              {m.suggestions && (
                <div style={{ marginTop:8 }}>
                  {m.suggestions.map((s,j)=>(
                    <span key={j} style={pill} onClick={()=>ask(s.question)}>{s.question}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <div style={{ display:"flex", gap:8, padding:10, borderTop:"1px solid #e5e7eb" }}>
          <input value={q} onChange={e=>setQ(e.target.value)}
            onKeyDown={e=>e.key==="Enter"&&ask()} placeholder="Type your question..."
            style={{ flex:1, padding:"10px 12px", border:"1px solid #e5e7eb", borderRadius:10 }} />
          <button onClick={()=>ask()} style={{ background:"#4f46e5", color:"#fff", border:"none", padding:"10px 14px", borderRadius:10, cursor:"pointer" }}>
            Send
          </button>
        </div>
      </div>
    </>
  );
}
