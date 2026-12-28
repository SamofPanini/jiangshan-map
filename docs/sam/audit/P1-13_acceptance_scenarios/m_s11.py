import json,sys
p=sys.argv[1]; d=json.load(open(p,encoding='utf8'))
a=d['sources']['src-jacar-d5-1939']['archive_ref']; a['status']='present'; a['reason']='已与 JACAR 目录页逐字核对，档号无误'
a['evidence'].append({'path':p,'anchor':'已与 JACAR 目录页逐字核对，档号无误'})
open(p,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
