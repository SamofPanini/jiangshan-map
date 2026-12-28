import json,sys
p=sys.argv[1]; d=json.load(open(p,encoding='utf8'))
d['sources']['src-jacar-d5-1939']['archive_ref']['status']='present'
open(p,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
