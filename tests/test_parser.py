import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'custom_components' / 'indoor_bike_ble'))
from parser import *
h=lambda s: bytes.fromhex(s.replace(' ',''))
a=parse_indoor_bike(h('56 03 53 07 48 02 64 00 6C 03 00 5C 00 00 00 00 00 00 00 FF'))
print(a)
assert abs(a['speed']-18.75)<1e-6 and a['cadence']==50 and a['distance']==876 and a['power']==92 and a['heart_rate']==0
b=parse_indoor_bike(h('56 03 A0 0F 4C 02 D6 00 73 03 00 C5 00 00 00 00 00 00 00 FF'))
print(b); assert b['power']==197
c=parse_cross_trainer(h('08 28 00 78 08 3A 00 00 00 00 53 06'))
print(c); assert c['elapsed_time']==1619 and c['steps_per_min']==58
d=parse_cross_trainer(h('01 05 00 6B 00 94 03 FF FF FF'))
print(d); assert d['power']==107
print(parse_heart_rate(h('00 5A')), parse_heart_rate(h('01 5A 00')))
print('OK')
