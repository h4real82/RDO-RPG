"""Read-only detection of visible map symbols. Candidates require visual review."""
import json,hashlib,math
from pathlib import Path
import cv2,numpy as np
root=Path(__file__).resolve().parents[1];out=root/'data/runtime/valentine/full-map-audit-2026-10-27';out.mkdir(parents=True,exist_ok=True)
ref=root/'data/reference/valentine';boundary=json.loads((ref/'playable-boundary.json').read_text());m=np.array(boundary['registration']['matrix']);imagePath=Path('D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Render Grenze/RenderGrenze.jpg');image=cv2.imread(str(imagePath));gray=cv2.cvtColor(image,cv2.COLOR_BGR2GRAY);red=(image[:,:,2]>image[:,:,1]*1.4)&(image[:,:,2]>image[:,:,0]*1.4);binary=np.uint8((gray<110)&~red)*255
contours,_=cv2.findContours(binary,cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)
layouts=[]
for b in json.loads((ref/'buildings/registry.json').read_text())['buildings']:
 d=json.loads((ref/'buildings'/b['file']).read_text());f=next((f for f in d['interior']['floorDefinitions'] if f['id']=='ground'),None)
 if f:layouts.append((b['id'],json.loads((ref/'buildings'/b['id']/f['file']).read_text())['layout']))
site=json.loads((ref/'north-environment.json').read_text())['constructionSite'];layouts.append(('authored-unfinished-house',site['position']))
def inside(p):
 x,z=p;poly=boundary['polygon'];odd=False
 for a,b in zip(poly,poly[1:]+poly[:1]):
  if (a[1]>z)!=(b[1]>z) and x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]:odd=not odd
 return odd
rows=[]
for contour in sorted(contours,key=cv2.contourArea,reverse=True):
 area=cv2.contourArea(contour);x,y,w,h=cv2.boundingRect(contour);poly=cv2.approxPolyDP(contour,.025*cv2.arcLength(contour,True),True)
 if not(100<area<6000 and 4<=len(poly)<=12 and 7<w<115 and 7<h<125 and .3<w/h<3 and area/(w*h)>.5):continue
 moments=cv2.moments(contour)
 if not moments['m00']:continue
 pixel=np.array([moments['m10']/moments['m00'],moments['m01']/moments['m00']]);point=m@np.array([*pixel,1])
 if not inside(point):continue
 if any(np.linalg.norm(point-np.array(r['world']))<2 for r in rows):continue
 near=sorted((math.hypot(point[0]-c['x'],point[1]-c['z']),i) for i,c in layouts)
 rows.append({'id':len(rows)+1,'pixel':pixel.tolist(),'world':point.tolist(),'areaMetres2':area*abs(np.linalg.det(m[:,:2])),'polygonPixels':poly[:,0,:].tolist(),'nearest':near[0][1],'distanceMetres':near[0][0],'status':'candidate-no-close-registry-centre' if near[0][0]>8 else 'near-registry-centre'})
view=image.copy()
for r in rows:
 color=(40,60,240) if r['distanceMetres']>8 else (50,170,40);cv2.polylines(view,[np.array(r['polygonPixels'])],True,color,2);px,py=map(int,r['pixel']);cv2.putText(view,str(r['id']),(px+5,py-5),cv2.FONT_HERSHEY_SIMPLEX,.5,(255,255,255),3);cv2.putText(view,str(r['id']),(px+5,py-5),cv2.FONT_HERSHEY_SIMPLEX,.5,color,1)
cv2.imwrite(str(out/'map-symbol-review.jpg'),view);(out/'map-symbols.json').write_text(json.dumps({'scope':'Image contours are review candidates, not original object identities or automatic layout authority.','imageSha256':hashlib.sha256(imagePath.read_bytes()).hexdigest(),'symbols':rows},indent=2))
print(json.dumps({'symbols':len(rows),'unmatched':[{'id':r['id'],'world':r['world'],'nearest':r['nearest'],'distance':round(r['distanceMetres'],1)} for r in rows if r['distanceMetres']>8]}))
