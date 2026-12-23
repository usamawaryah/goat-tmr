import openpyxl,sys,json,re
ws=openpyxl.load_workbook(sys.argv[1],data_only=True).active
rows=[r for r in ws.iter_rows(min_row=4,values_only=True) if r[1]]
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')
def num(v): return float(v) if isinstance(v,(int,float)) else 0.0
def ne(me):
  return dict(nel=round(0.703*me-0.19,2) if me else 0,
    nem=round(1.37*me-0.138*me**2+0.0105*me**3-1.12,2) if me else 0,
    neg=round(1.42*me-0.174*me**2+0.0122*me**3-1.65,2) if me else 0)
out=[]
for i,r in enumerate(rows):
  idx=i+1
  name=r[1].strip()
  f=dict(id=slug(name),name=name,dm=num(r[2]),cp=num(r[3]),ee=num(r[4]),cf=num(r[5]),ndf=num(r[6]),adf=num(r[7]),ash=num(r[8]),tdn=num(r[9]),me=num(r[10]),nel=num(r[11]),nem=num(r[12]),neg=num(r[13]),ca=num(r[14]),p=num(r[15]))
  # groups by position in sheet
  if idx<=9: g='grain'
  elif idx<=27: g='protein'
  elif idx<=39: g='byproduct'
  elif idx<=44: g='animal'
  elif idx<=66: g='green'
  elif idx<=82: g='dry'
  else: g='other'
  if 'silage' in name.lower(): g='silage'
  if name in('Bone meal','Dicalciul Phosphate (DCP) Bone origin','Mineral Mix','Calcium carbonate'): g='mineral'
  if name in('Vegetable oil','Animal Fats','Bypass Fat 84%'): g='fat'
  if name in('Potato raw','Potato chips cake','Bakery waste/salanty waste'): g='byproduct'
  if name in('urea','Yeast','Toxin Binder'): g='additive'
  if name.startswith('Wanda'): g='wanda'
  if name in('Wheat straw','Sorghum Hay'): g='dry'
  if name=='Dicalciul Phosphate (DCP) Bone origin': f['name']='Dicalcium Phosphate (DCP) Bone origin'; f['id']='dcp'
  if name=='urea': f['name']='Urea'
  if name=='Caster seed cake': f['name']='Castor seed cake'; f['id']='castor-seed-cake'
  f['group']=g
  out.append(f)
by={f['name']:f for f in out}
notes={}
def fix(n,**kw):
  by[n].update(kw); notes[by[n]['id']]=kw
fix('Castor seed cake',ee=7.5)
fix('Corn gluten feed 30%',me=3.02,**ne(3.02))
fix('Molasses',tdn=72)
fix('Rice bran',tdn=66)
fix('Yeast',me=2.93,**ne(2.93))
fix('Calcium carbonate',ash=96,tdn=0,me=0,nel=0,nem=0,neg=0,cp=0)
fix('Toxin Binder',cp=0,ee=0,cf=0,ndf=0,adf=0,ash=0,tdn=0,me=0,nel=0,nem=0,neg=0,ca=0,p=0)
w=by['Wanda Own']
for k in ['dm','cp','ndf','adf','tdn','me','nem','neg','ca','p']: w[k]=round(w[k],2)
w['nel']=1.70
# Wanda Own/Market are placeholders the user fills; keep Own's values, Market zero
by['Wanda Market'].update(dm=90)
# extra additives not in sheet
out.append(dict(id='salt',name='Salt (common)',dm=99,cp=0,ee=0,cf=0,ndf=0,adf=0,ash=99,tdn=0,me=0,nel=0,nem=0,neg=0,ca=0,p=0,group='mineral',added=True))
out.append(dict(id='ammonium-chloride',name='Ammonium chloride',dm=99,cp=0,ee=0,cf=0,ndf=0,adf=0,ash=0,tdn=0,me=0,nel=0,nem=0,neg=0,ca=0,p=0,group='additive',added=True))
# legume straws the farmer buys, not in sheet (typical averages, not lab values)
for i,n,cf,ndf,adf,ash,tdn,me,ca,p,al in [
  ('mongi-ka-kara','Mongi ka kara',35,55,42,9,48,1.74,1.2,0.15,['Monji ka kara', 'Moongi ka kara', 'Mungi ka kara', 'Mongi ka missa', 'Mungi ka missa', 'Moong straw', 'Mung bean straw']),
  ('masar-ka-missa','Masar ka missa',36,52,38,8,52,1.88,1.0,0.12,['Masoor ka missa', 'Masur ka missa', 'Masar ka kara', 'Lentil straw']),
]:
  out.append(dict(id=i,name=n,dm=90,cp=8,ee=1.5,cf=cf,ndf=ndf,adf=adf,ash=ash,tdn=tdn,me=me,**ne(me),ca=ca,p=p,group='dry',added=True,maxPct=30,aliases=al))
# limits as % of DM (max) and flags
lim={'urea':1,'molasses':10,'cotton-seed-cake-undec':20,'castor-seed-cake':5,'guar-meal':10,'mango-seed-kernels-fresh':10,
 'feather-meal':3,'blood-meal':3,'fish-meal':5,'bone-meal':2,'dcp':2,'mineral-mix':2,'calcium-carbonate':2,'salt':1,
 'vegetable-oil':3,'animal-fats':3,'bypass-fat-84':3,'dates-whole':15,'dates-depitted':15,'bakery-waste-salanty-waste':15,
 'potato-chips-cake':10,'citrus-pulp-fresh':20,'sugar-beet-pulp-wet':20,'corn-steep-liquor':5,'poppy-seed-cake':10,
 'rice-polishing':20,'rice-bran':20,'rice-bran-defatted':25,'almond-cake':15,'yeast':2,'toxin-binder':0.2,
 'ammonium-chloride':1,'mango-peels-fresh':15,'potato-raw':15,'cottonseed-hulls':15,'corn-gluten-meal-60':15,'sunflower-cake':20,'palm-kernel-cake':20}
warn={'castor-seed-cake':'Contains ricin (toxic). Use only detoxified cake.','urea':'Never for kids. Mix very evenly; max 1% of DM.',
 'cotton-seed-cake-undec':'Gossypol: keep under 20% of DM, lower for kids and breeding bucks.','guar-meal':'Anti-nutrients: keep under 10% of DM.',
 'molasses':'Above 10% can cause loose dung.'}
for f in out:
  if f['id'] in lim: f['maxPct']=lim[f['id']]
  if f['id'] in warn: f['warning']=warn[f['id']]
  if f['id'] in notes: f['corrected']=True
  for k in list(f):
    if isinstance(f[k],float): f[k]=round(f[k],3)
ids=[f['id'] for f in out]; assert len(ids)==len(set(ids)),[x for x in ids if ids.count(x)>1]
json.dump(out,open(sys.argv[2],'w'),indent=1)
print(len(out)); print(sorted(set(f['group'] for f in out)))
missing=[k for k in lim if k not in ids]; print('missing lim ids',missing)
