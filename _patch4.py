import io
p=r"src\features\ai\AIInsightsPage.tsx"
s=io.open(p,'r',encoding='utf-8').read()
old = """            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {coachPrompts.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => askCoach(prompt)} className="rounded-full bg-light-surface-container-low px-3 py-1.5 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high">{prompt}</button>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); askCoach(coachInput) }} className="flex items-center gap-gutter-sm">
                <input type="text" value={coachInput} onChange={(e) => setCoachInput(e.target.value)} placeholder="Ask about spending, budgets, or savings..." aria-label="Ask AI Financial Coach" className="flex-1 rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-lg py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary" />
                <button type="submit" disabled={!coachInput.trim()} className="inline-flex shrink-0 items-center justify-center gap-gutter-xs rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60"><Send className="h-[18px] w-[18px]" aria-hidden="true" />Ask</button>
              </form>
            </div>"""
new = r"""            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {[
                  { label: 'Top categories', q: 'Where am I spending most?' },
                  { label: 'Savings plan', q: 'How can I save this month?' },
                  { label: 'Unusual spends', q: 'Any unusual spending?' },
                  { label: 'Budget status', q: 'How are my budgets doing?' },
                  { label: 'Forecast', q: 'What is my month-end forecast?' },
                ].map((a) => (
                  <button key={a.label} type="button" onClick={() => askCoach(a.q)} className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-low px-3 py-1.5 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high">
                    <Sparkles className="h-3 w-3 text-light-primary" aria-hidden="true" />{a.label}
                  </button>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); askCoach(coachInput) }} className="flex items-center gap-gutter-sm">
                <input type="text" value={coachInput} onChange={(e) => setCoachInput(e.target.value)} placeholder="Ask about spending, budgets, or savings..." aria-label="Ask AI Financial Coach" className="flex-1 rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-lg py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary" />
                <button type="submit" disabled={!coachInput.trim() || isCoachTyping} className="inline-flex shrink-0 items-center justify-center gap-gutter-xs rounded-full bg-light-primary px-gutter-lg py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60"><Send className="h-[18px] w-[18px]" aria-hidden="true" />Ask</button>
              </form>
              <div className="flex items-center justify-between gap-gutter-sm">
                <p className="font-body text-[12px] text-light-on-surface-variant">Uses your real expense & budget data • no bank credentials</p>
                <button type="button" onClick={clearCoach} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-label text-label-md text-light-on-surface-variant transition-colors hover:bg-light-surface-container-low hover:text-light-on-surface">
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />Clear chat
                </button>
              </div>
            </div>"""
if old not in s:
    print('NOTFOUND'); raise SystemExit(1)
io.open(p,'w',encoding='utf-8',newline='').write(s.replace(old,new,1))
print('ok')
