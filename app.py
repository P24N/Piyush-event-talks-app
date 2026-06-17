from flask import Flask, render_template, jsonify, request
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
import datetime
import traceback

app = Flask(__name__)

# Simple in-memory cache to prevent spamming the Google Cloud feed endpoint
cache = {
    "notes": None,
    "last_updated": None
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_release_notes(xml_data):
    root = ET.fromstring(xml_data)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    parsed_notes = []
    note_id_counter = 0
    
    for entry in root.findall('atom:entry', ns):
        title = entry.find('atom:title', ns)
        date_str = title.text.strip() if title is not None else "Unknown Date"
        
        updated_el = entry.find('atom:updated', ns)
        updated_str = updated_el.text.strip() if updated_el is not None else ""
        
        link_el = entry.find('atom:link[@rel="alternate"]', ns)
        if link_el is None:
            link_el = entry.find('atom:link', ns)
        link_href = link_el.attrib.get('href', '') if link_el is not None else ""
        
        content_el = entry.find('atom:content', ns)
        if content_el is None or not content_el.text:
            continue
            
        content_html = content_el.text
        soup = BeautifulSoup(content_html, 'html.parser')
        
        current_type = "Update"
        current_elements = []
        
        def save_sub_entry(type_name, elements):
            nonlocal note_id_counter
            if not elements:
                return
            # Compile HTML
            sub_html = "".join(str(el) for el in elements)
            # Compile plain text for the Twitter input
            sub_soup = BeautifulSoup(sub_html, 'html.parser')
            sub_text = sub_soup.get_text(separator=' ', strip=True)
            
            note_id_counter += 1
            parsed_notes.append({
                "id": f"note-{note_id_counter}",
                "date": date_str,
                "raw_date": updated_str,
                "type": type_name,
                "content_html": sub_html,
                "content_text": sub_text,
                "link": link_href
            })

        # Group by <h3> tags
        for child in soup.children:
            if child.name == 'h3':
                save_sub_entry(current_type, current_elements)
                current_type = child.get_text(strip=True)
                current_elements = []
            elif child.name:
                current_elements.append(child)
                
        # Save the trailing group
        save_sub_entry(current_type, current_elements)
        
    return parsed_notes

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    # Return from cache if available and not forcing refresh
    if not force_refresh and cache["notes"] is not None:
        return jsonify({
            "status": "success",
            "source": "cache",
            "last_updated": cache["last_updated"],
            "notes": cache["notes"]
        })
        
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        
        notes = parse_release_notes(response.content)
        
        cache["notes"] = notes
        cache["last_updated"] = datetime.datetime.now().isoformat()
        
        return jsonify({
            "status": "success",
            "source": "network",
            "last_updated": cache["last_updated"],
            "notes": notes
        })
    except Exception as e:
        print(f"Error fetching release notes: {e}")
        traceback.print_exc()
        
        # If network call fails but we have cached notes, fallback to cache
        if cache["notes"] is not None:
            return jsonify({
                "status": "warning",
                "message": f"Failed to fetch new data: {str(e)}. Displaying cached data.",
                "source": "cache_fallback",
                "last_updated": cache["last_updated"],
                "notes": cache["notes"]
            })
            
        return jsonify({
            "status": "error",
            "message": f"Could not retrieve release notes: {str(e)}"
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
