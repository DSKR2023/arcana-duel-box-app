# Opens a SEPARATE Edge window (own profile in art/.edge_profile, not your normal Edge) and waits for you to be logged in to ChatGPT.
# Run once: python art/chatgpt_probe.py   -> log in in the window that opens; the login is kept in art/.edge_profile for later runs.
import sys,os,time
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__))
with sync_playwright() as p:
    ctx=p.chromium.launch_persistent_context(os.path.join(HERE,'.edge_profile'),channel='msedge',headless=False,viewport={'width':1280,'height':900},args=['--disable-blink-features=AutomationControlled'])
    pg=ctx.pages[0] if ctx.pages else ctx.new_page()
    pg.goto('https://chatgpt.com/',wait_until='domcontentloaded')
    t0=time.time();state='waiting';ok=0
    while time.time()-t0<1500:
        try:
            out=pg.get_by_role('button',name='ログイン').count()+pg.get_by_role('button',name='Log in').count()+pg.get_by_role('link',name='ログイン').count()
            box=pg.locator('#prompt-textarea, div[contenteditable="true"]').count()
            ok=ok+1 if (out==0 and box>0 and 'chatgpt.com' in pg.url and '/auth' not in pg.url) else 0
            if ok>=3:state='LOGGED_IN';break
        except Exception:ok=0
        time.sleep(4)
    print('STATE',state,'url',pg.url,flush=True)
    ctx.close()
