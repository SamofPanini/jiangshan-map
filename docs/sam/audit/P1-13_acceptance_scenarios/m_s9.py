import json,sys
p=sys.argv[1]; f='docs/sam/audit/P0b-6_jacar_catalog.md'; t=open(f,encoding='utf8').read()
assert t.count('日期有 昭和十四年十月七日 等')>=1
t=t.replace('日期有 昭和十四年十月七日 等','日期有 昭和十四年十月七日 等。',1); open(f,'w',encoding='utf8').write(t)
d=json.load(open(p,encoding='utf8'))
a=d['sources']['src-jacar-d5-1939']['archive_ref']; a['status']='present'; a['reason']='已核'
a['evidence'].append({'path':f,'anchor':'日期有 昭和十四年十月七日 等。'})
open(p,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
