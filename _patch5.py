import io
p=r"src\features\ai\AIInsightsPage.tsx"
s=io.open(p,'r',encoding='utf-8').read()
old = """              <div className=\"flex items-center gap-gutter-sm\">\n                <span className=\"flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-secondary-container/70 text-light-on-secondary-container\"><Sparkles className=\"h-[18px] w-[18px]\" aria-hidden=\"true\" /></span>\n                <div>\n                  <h2 className=\"font-headline text-headline-sm text-light-on-surface\">Ask AI Financial Coach</h2>\n                  <p className=\"font-body text-body-sm text-light-on-surface-variant\">Answers based on your real spending data</p>\n                </div>\n              </div>"""
new = r"""              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-secondary-container/70 text-light-on-secondary-container"><Bot className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">Ask AI Financial Coach</h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">Answers based on your real spending data</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-light-secondary-container/40 px-2.5 py-1 font-label text-[11px] text-light-on-secondary-container"><span className="h-1.5 w-1.5 rounded-full bg-light-secondary" aria-hidden="true" />Live data</span>
              </div>"""
if old not in s:
    print('NOTFOUND')
else:
    io.open(p,'w',encoding='utf-8',newline='').write(s.replace(old,new,1)); print('ok')
