"""Finds the newest Zaymivo video from YouTube's public channel feed.
Writes time-lock/latest.json and, when a NEW video appears, sends a push alert
through OneSignal (only if the ONESIGNAL_REST_KEY secret is set)."""
import json, os, re, sys, urllib.request, xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'time-lock', 'latest.json')
CONFIG = os.path.join(ROOT, 'time-lock', 'config.js')
UA = {'User-Agent': 'Mozilla/5.0 (TIME LOCK latest-video check)', 'Accept-Language': 'en'}

def get(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8', 'replace')

def config_value(key):
    txt = open(CONFIG, encoding='utf-8').read()
    m = re.search(key + r'\s*:\s*"([^"]*)"', txt)
    return m.group(1).strip() if m else ''

old = {}
if os.path.exists(OUT):
    try: old = json.load(open(OUT, encoding='utf-8'))
    except Exception: old = {}

channel_id = os.environ.get('CHANNEL_ID') or old.get('channelId', '')
if not channel_id:
    handle_url = config_value('channelUrl').split('?')[0] or 'https://www.youtube.com/@zaymivo'
    page = get(handle_url)
    m = re.search(r'"(?:externalId|channelId)":"(UC[\w-]{22})"', page) or re.search(r'youtube\.com/channel/(UC[\w-]{22})', page)
    if not m:
        sys.exit('Could not find the channel id on ' + handle_url)
    channel_id = m.group(1)

feed = get('https://www.youtube.com/feeds/videos.xml?channel_id=' + channel_id)
ns = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015'}
entry = ET.fromstring(feed).find('a:entry', ns)
new = {'channelId': channel_id}
if entry is not None:
    vid = entry.find('yt:videoId', ns).text
    new.update({'id': vid, 'title': entry.find('a:title', ns).text or 'New video',
                'url': 'https://www.youtube.com/watch?v=' + vid,
                'published': entry.find('a:published', ns).text})

force = os.environ.get('FORCE_TEST') == '1'
if new == old and not force:
    print('No change:', new.get('id'))
    sys.exit(0)

if new != old:
    json.dump(new, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('Wrote', new)

# push only for a genuinely new video, never on the very first run
is_new = bool(new.get('id')) and bool(old) and new.get('id') != old.get('id')
key, app_id = os.environ.get('ONESIGNAL_REST_KEY', '').strip(), config_value('oneSignalAppId')
site = 'https://zaymivo.github.io/TIME/time-lock/'
if force or is_new:
    if new.get('id'):
        body = {'headings': {'en': 'New from Zaymivo'}, 'contents': {'en': new['title']}, 'url': new['url'],
                'chrome_web_image': 'https://i.ytimg.com/vi/%s/maxresdefault.jpg' % new['id']}
    else:  # test alert before the first video exists
        body = {'headings': {'en': 'TIME LOCK'}, 'contents': {'en': 'Alerts are working. You will hear about every new Zaymivo video.'}, 'url': site}
    body.update({'app_id': app_id, 'target_channel': 'push', 'included_segments': ['Total Subscriptions'],
                 'chrome_web_icon': site + 'icons/icon-192.png'})
    is_new = True
if is_new and key and app_id:
    res = get('https://api.onesignal.com/notifications?c=push', data=json.dumps(body).encode(),
              headers={'Authorization': 'Key ' + key, 'Content-Type': 'application/json'})
    print('Push sent:', res[:300])
elif is_new:
    print('New video, but push is not set up yet (OneSignal App ID or REST key missing).')
