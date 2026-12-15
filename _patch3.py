import io
p=r"src\features\ai\AIInsightsPage.tsx"
s=io.open(p,'r',encoding='utf-8').read()
old = """      <div className=\"flex max-h-64 flex-col gap-2 overflow-y-auto rounded-xl bg-light-surface-container-low p-gutter-md\">
                {coachMessages.map((m, idx) => (
                  <div key={idx} className={`rounded-2xl px-3.5 py-2 font-body text-body-md ${m.role === 'user' ? 'ml-auto max-w-[85%] bg-light-primary text-light-on-primary' : 'mr-auto max-w-[92%] border border-light-outline-variant/40 bg-light-surface-container-lowest text-light-on-surface'}`}>{m.text}</div>
                ))}
              </div>"""
new = r"""      <div className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-xl bg-light-surface-container-low p-gutter-md">
                {coachMessages.map((m, idx) => (
                  <div key={idx} className={`max-w-[92%] rounded-2xl px-3.5 py-2 ${m.role === 'user' ? 'ml-auto bg-light-primary text-light-on-primary' : 'mr-auto border border-light-outline-variant/40 bg-light-surface-container-lowest text-light-on-surface'}`}>
                    {m.role === 'ai' && <p className="mb-1 font-label text-[11px] uppercase tracking-wide text-light-on-surface-variant/80">Coach</p>}
                    <p className="whitespace-pre-line font-body text-body-md">{m.text}</p>
                    {m.meta && <p className={`mt-1 font-label text-[11px] ${m.role === 'user' ? 'text-light-on-primary/80' : 'text-light-on-surface-variant'}`}>{m.meta}</p>}
                  </div>
                ))}
                {isCoachTyping && (
                  <div className="mr-auto inline-flex items-center gap-2 rounded-2xl border border-light-outline-variant/40 bg-light-surface-container-lowest px-3.5 py-2 font-body text-body-sm text-light-on-surface-variant">
                    <span className="inline-flex gap-1"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-light-primary" /><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-light-primary [animation-delay:120ms]" /><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-light-primary [animation-delay:240ms]" /></span>
                    Analyzing your spending...
                  </div>
                )}
                <div ref={coachEndRef} />
              </div>"""
if old not in s:
    # try normalized
    import re
    # fallback simple replace by marker
    marker = "              <div className=\"flex max-h-64 flex-col gap-2 overflow-y-auto rounded-xl bg-light-surface-container-low p-gutter-md\">"
    if marker not in s:
        print('NOTFOUND'); raise SystemExit(1)
    # replace block up to closing div of messages container
    end = s.find("            </div>\n            <div className=\"flex flex-col gap-gutter-md\">", s.find(marker))
    s = s[:s.find(marker)] + new + s[end:]
else:
    s = s.replace(old, new, 1)
io.open(p,'w',encoding='utf-8',newline='').write(s)
print('ok')
