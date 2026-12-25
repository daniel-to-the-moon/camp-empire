# 重新裁手写字库：python3 subset.py Xiaolai-Regular.ttf PatrickHand-Regular.ttf（要先装 fonttools 和 brotli）。游戏里新增了字库外的汉字时跑一遍
import sys,glob
from fontTools import subset
from fontTools.ttLib import TTFont
import os; W=os.path.join(os.path.dirname(os.path.abspath(__file__)),"../../public/vanlife/")
t=''.join(open(f).read() for f in glob.glob(W+'js/*.js')+[W+'index.html'])
cjk=sorted({c for c in t if ord(c)>0x2000 and ord(c)<0xffff}); 
def go(src,out,chars):
    o=subset.Options(); o.flavor='woff2'; o.hinting=False; o.layout_features=['kern','liga']; o.name_IDs=['*']; o.notdef_outline=True
    f=TTFont(src); s=subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(f); f.flavor='woff2'; f.save(out); 
    import os; cm=TTFont(out).getBestCmap(); print(out,len(chars),'missing',''.join(c for c in chars if ord(c) not in cm)[:60],os.path.getsize(out))
asc=[chr(i) for i in range(32,127)]
go(sys.argv[1],W+"fonts/hand-zh.woff2",cjk+asc); go(sys.argv[2],W+"fonts/hand-en.woff2",asc+list('‘’“”…–—éèçü°·×'))
