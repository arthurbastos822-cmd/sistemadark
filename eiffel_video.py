from PIL import Image, ImageDraw
import math, os, subprocess

W,H=540,960
OUT=os.path.join(os.path.dirname(__file__), 'eiffel_video')
os.makedirs(OUT, exist_ok=True)
INK=(48,29,48); SKY=(153,207,215); GOLD=(233,177,98)

def poly(d, pts, fill, width=5):
    d.polygon(pts, fill=fill, outline=INK, width=width)
def tower(d,x,y,s):
    def P(points): return [(int(x+a*s),int(y+b*s)) for a,b in points]
    poly(d,P([(-125,0),(-92,0),(-59,-113),(-43,-207),(-20,-285),(-12,-356),(12,-356),(20,-285),(43,-207),(59,-113),(92,0),(125,0),(72,-10),(50,-55),(-50,-55),(-72,-10)]),(116,91,88),4)
    for yy,ww in [(-105,65),(-205,49),(-285,27)]:
        d.line(P([(-ww,yy),(ww,yy)]),fill=INK,width=max(2,int(s*6)))
        d.line(P([(-ww,yy+5),(ww,yy+5)]),fill=(218,173,131),width=max(1,int(s*2)))
    for yy,ww in [(-85,68),(-150,55),(-230,40),(-300,22)]:
        d.line(P([(-ww,yy),(ww*.8,yy-36),(-ww*.7,yy-36),(ww,yy)]), fill=INK,width=max(1,int(s*3)))
    d.line(P([(0,-356),(0,-405)]),fill=INK,width=max(2,int(s*4)))

def person(d,x,y,s,coat,hat=True,ang=0):
    def p(a,b): return (int(x+a*s),int(y+b*s))
    def ell(box,fill): d.ellipse((*p(box[0],box[1]),*p(box[2],box[3])),fill=fill,outline=INK,width=max(2,int(5*s)))
    d.line([p(-24,-58),p(-35,0)],fill=INK,width=max(3,int(11*s)));d.line([p(24,-58),p(35,0)],fill=INK,width=max(3,int(11*s)))
    poly(d,[p(-45,-150),p(45,-150),p(38,-60),p(-38,-60)],coat,max(2,int(5*s)))
    d.line([p(-35,-125),p(-68,-82)],fill=INK,width=max(3,int(9*s)))
    d.line([p(35,-125),p(70,-100+ang)],fill=INK,width=max(3,int(9*s)))
    ell((-48,-230,48,-140),(249,205,169))
    ell((-22,-195,-13,-185),INK);ell((14,-195,23,-185),INK)
    d.arc((*p(-17,-175),*p(18,-155)),0,170,fill=INK,width=max(2,int(3*s)))
    if hat:
        poly(d,[p(-39,-224),p(-32,-273),p(31,-273),p(40,-224)],(49,49,63),max(2,int(4*s)))
        d.line([p(-55,-225),p(55,-225)],fill=INK,width=max(3,int(7*s)))

def scene(f):
    t=f/30; shot=min(6,int(t/3.6)); u=(t-shot*3.6)/3.6
    im=Image.new('RGB',(W,H),SKY); d=ImageDraw.Draw(im)
    d.ellipse((330,62,465,197),fill=(255,222,157))
    for j in range(7):
        x=(j*113+int(t*3))%690-75;y=185+(j%3)*42
        d.ellipse((x,y,x+100,y+27),fill=(224,235,221))
    d.rectangle((0,675,W,H),fill=(185,156,122));d.rectangle((0,675,W,690),fill=INK)
    for i in range(7):
        x=i*100-30; h=120+(i%3)*40
        d.rectangle((x,675-h,x+94,675),fill=[(222,189,156),(231,202,175),(204,171,150)][i%3],outline=INK,width=4)
        poly(d,[(x-5,675-h),(x+48,635-h),(x+99,675-h)],(91,87,101),3)
        for yy in (705-h,745-h):
            for xx in (x+16,x+55):d.rectangle((xx,yy,xx+18,yy+26),fill=(74,91,98),outline=INK,width=2)
    bob=math.sin(t*3)*3
    if shot==0:
        tower(d,270,700,1.34+u*.12)
        person(d,107,877+bob,.95,(53,83,101));person(d,441,870-bob,.8,(138,83,74))
    elif shot==1:
        tower(d,325,699,.95)
        person(d,182+u*25,873+bob,1.35,(52,78,91))
        poly(d,[(342,642),(466,637),(471,755),(346,760)],(242,226,191))
        for z in range(3):d.line((360,664+z*20,450,659+z*20),fill=(128,107,91),width=4)
    elif shot==2:
        tower(d,272,691,.8)
        person(d,118,871+bob,1.05,(54,77,91));person(d,294,871-bob,1.05,(127,82,74));person(d,442,871+bob,1.05,(103,109,76))
    elif shot==3:
        person(d,140,900+bob,1.4,(53,77,93));person(d,414,900-bob,1.4,(137,86,74))
        poly(d,[(197,490),(339,482),(347,668),(205,676)],(240,226,191))
        for i in range(4): d.line((220,515+i*27,322,510+i*27),fill=(151,123,99),width=4)
        for i in range(3):
            xx=258+int(70*math.sin(u*math.pi))+i*14
            d.ellipse((xx,712-i*13,xx+36,746-i*13),fill=(239,192,72),outline=INK,width=4)
    elif shot==4:
        tower(d,365,693,.72)
        person(d,150+int(u*130),865+bob,1.2,(53,77,93))
        poly(d,[(230,738),(290,738),(302,800),(220,800)],(153,102,69))
        d.arc((217,714,305,774),180,360,fill=INK,width=6)
        for i in range(3):d.line((90-i*15,780+i*14,145-i*15,780+i*14),fill=(249,230,199),width=5)
    elif shot==5:
        person(d,165,880+bob,1.3,(136,83,74));person(d,406,880-bob,1.2,(75,76,100))
        poly(d,[(224,535),(337,530),(342,681),(229,686)],(242,226,191))
        d.line((249,563,318,558),fill=(146,116,99),width=5)
        d.line((249,592,318,587),fill=(146,116,99),width=5)
        d.ellipse((372,425,407,461),fill=(246,222,172),outline=INK,width=4)
        d.line((390,460,390,485),fill=INK,width=6)
    else:
        d.rectangle((0,0,W,675),fill=(234,176,146))
        d.ellipse((56,100,230,274),fill=(255,216,158))
        tower(d,270,725,1.38-u*.13)
        person(d,95,891+bob,.8,(53,77,93));person(d,441,891-bob,.8,(137,86,74))
    return im

if __name__=='__main__':
    import sys
    if len(sys.argv)>1 and sys.argv[1]=='stills':
        frames=[20,130,240,350,460,570,680]
        sheet=Image.new('RGB',(540*4,960*2),(255,255,255))
        for i,f in enumerate(frames):sheet.paste(scene(f),((i%4)*540,(i//4)*960))
        sheet.thumbnail((1080,960));sheet.save(os.path.join(OUT,'cenas.jpg'),quality=90)
    else:
        path=os.path.join(OUT,'torre-eiffel-sem-audio.mp4')
        cmd=['ffmpeg','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',f'{W}x{H}','-framerate','30','-i','-','-an','-vf','scale=1080:1920:flags=lanczos','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',path]
        p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        try:
            for f in range(756): p.stdin.write(scene(f).tobytes())
        finally: p.stdin.close()
        if p.wait()!=0: raise SystemExit('Falha na renderização')
