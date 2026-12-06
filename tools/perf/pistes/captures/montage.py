# BS92 : assemble les captures de pose-rendu-pose.mjs (CAPTURE=cap-<piste>/ pour base, s1, p3b, s2, s3c) en une planche par style, et compte les pixels qui diffèrent de l actuel.
# À lancer depuis le dossier qui contient les cap-*/ ; écrit captures/<style>.png.
import os, sys
from PIL import Image, ImageDraw
import numpy as np
cols=[('base','Actuel'),('s1','1 Sprites'),('p3b','3b Sans effets sec.'),('s2','2 Canvas'),('s3c','3c Calque par ligne')]
etats=['repos','allume','efface']
crop=(20,840,424,1020)
os.makedirs('captures',exist_ok=True)
for st in ['marbre','metal','beton']:
    W=crop[2]-crop[0]; H=crop[3]-crop[1]
    out=Image.new('RGB',(len(cols)*(W+6)+70,len(etats)*(H+6)+24),(40,40,40)); d=ImageDraw.Draw(out)
    for j,(c,l) in enumerate(cols): d.text((70+j*(W+6),6),l,fill=(255,255,255))
    for i,e in enumerate(etats):
        d.text((4,24+i*(H+6)+H//2),e,fill=(255,255,255))
        for j,(c,l) in enumerate(cols):
            im=Image.open(f'cap-{c}/{st}-ligne1-{e}.png').convert('RGB').crop(crop)
            out.paste(im,(70+j*(W+6),24+i*(H+6)))
    out.save(f'captures/{st}.png',optimize=True)
# écarts au pixel avec l'actuel (au repos : > 8 sur au moins un canal)
print('part des pixels de la grille qui diffèrent de plus de 8 (zone de la grille), par état')
for st in ['marbre','metal','beton']:
    for e in etats:
        a=np.asarray(Image.open(f'cap-base/{st}-ligne1-{e}.png').convert('RGB')).astype(int)[620:1020]
        row=[]
        for c,l in cols[1:]:
            b=np.asarray(Image.open(f'cap-{c}/{st}-ligne1-{e}.png').convert('RGB')).astype(int)[620:1020]
            row.append(f'{c} {100*(np.abs(a-b).max(axis=2)>8).mean():.1f}%')
        print(f'{st:7s} {e:7s}', '  '.join(row))
