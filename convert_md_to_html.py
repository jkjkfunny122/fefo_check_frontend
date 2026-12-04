#!/usr/bin/env python3
import re
import os

def markdown_to_html(markdown_text, title="Documentation"):
    """Convert markdown to HTML"""
    
    # Basic HTML escaping
    html = markdown_text
    
    # Convert headers
    html = re.sub(r'^### (.*?)$', r'<h3>\1</h3>', html, flags=re.MULTILINE)
    html = re.sub(r'^## (.*?)$', r'<h2>\1</h2>', html, flags=re.MULTILINE)
    html = re.sub(r'^# (.*?)$', r'<h1>\1</h1>', html, flags=re.MULTILINE)
    
    # Convert code blocks
    html = re.sub(r'```bash\n(.*?)\n```', r'<code>\1</code>', html, flags=re.DOTALL)
    html = re.sub(r'```json\n(.*?)\n```', r'<code>\1</code>', html, flags=re.DOTALL)
    html = re.sub(r'```\n(.*?)\n```', r'<code>\1</code>', html, flags=re.DOTALL)
    html = re.sub(r'```(.*?)\n(.*?)\n```', r'<code>\2</code>', html, flags=re.DOTALL)
    
    # Convert inline code
    html = re.sub(r'`([^`]+)`', r'<code style="display: inline; padding: 2px 8px; background: #f5f7fb; border-radius: 3px; border-left: 2px solid #667eea;">\1</code>', html)
    
    # Convert bold
    html = re.sub(r'\*\*(.*?)\*\*', r'<strong>\1</strong>', html)
    html = re.sub(r'__(.*?)__', r'<strong>\1</strong>', html)
    
    # Convert italic
    html = re.sub(r'\*(.*?)\*', r'<em>\1</em>', html)
    
    # Convert lists
    lines = html.split('\n')
    in_list = False
    new_lines = []
    
    for line in lines:
        if re.match(r'^- ', line):
            if not in_list:
                new_lines.append('<ul>')
                in_list = True
            item = re.sub(r'^- (.*)', r'<li>\1</li>', line)
            new_lines.append(item)
        else:
            if in_list and line.strip():
                new_lines.append('</ul>')
                in_list = False
            new_lines.append(line)
    
    if in_list:
        new_lines.append('</ul>')
    
    html = '\n'.join(new_lines)
    
    # Convert paragraphs
    html = re.sub(r'\n\n+', r'</p><p>', html)
    html = '<p>' + html + '</p>'
    
    # Clean up
    html = html.replace('<p></p>', '')
    html = html.replace('<p><h', '<h')
    html = html.replace('</h></p>', '</h>')
    html = html.replace('<p><ul>', '<ul>')
    html = html.replace('</ul></p>', '</ul>')
    html = html.replace('<p><code>', '<code>')
    html = html.replace('</code></p>', '</code>')
    html = html.replace('<p><table>', '<table>')
    html = html.replace('</table></p>', '</table>')
    
    return html

def create_html_page(markdown_path, html_path, title):
    """Create HTML page from markdown"""
    
    with open(markdown_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    html_content = markdown_to_html(content, title)
    
    # Create full HTML page
    full_html = f'''<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{title} - FEFO System</title>
    <link href="https://fonts.googleapis.com/css2?family=Kanit:wght@100;300;400;500;600;700;800;900&display=swap" rel="stylesheet">
    <style>
        * {{
            margin: 0;
            padding: 0;
            box-sizing: border-box;
            font-family: "Kanit", "DM Sans", "Noto Sans Thai", sans-serif;
        }}

        body {{
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
            line-height: 1.8;
        }}

        .container {{
            max-width: 900px;
            margin: 0 auto;
            background: white;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
            overflow: hidden;
        }}

        header {{
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 40px;
            text-align: center;
        }}

        header h1 {{
            font-size: 36px;
            margin-bottom: 10px;
        }}

        header p {{
            font-size: 16px;
            opacity: 0.9;
        }}

        .content {{
            padding: 40px;
            max-height: 600px;
            overflow-y: auto;
        }}

        h1, h2, h3 {{
            color: #667eea;
            margin-top: 30px;
            margin-bottom: 15px;
            border-bottom: 2px solid #eee;
            padding-bottom: 10px;
        }}

        h1 {{ font-size: 32px; }}
        h2 {{ font-size: 24px; }}
        h3 {{ font-size: 18px; }}

        p {{
            color: #555;
            font-size: 15px;
            margin-bottom: 15px;
        }}

        ul {{
            margin-left: 20px;
            margin-bottom: 15px;
        }}

        li {{
            color: #555;
            font-size: 15px;
            margin-bottom: 8px;
        }}

        code {{
            background: #f5f7fb;
            border-left: 4px solid #667eea;
            padding: 10px 15px;
            border-radius: 4px;
            display: block;
            margin: 15px 0;
            font-family: 'Courier New', monospace;
            font-size: 13px;
            overflow-x: auto;
            color: #333;
        }}

        table {{
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
        }}

        table th {{
            background: #f8f9ff;
            color: #667eea;
            padding: 12px;
            text-align: left;
            font-weight: 600;
            border-bottom: 2px solid #667eea;
        }}

        table td {{
            padding: 12px;
            border-bottom: 1px solid #eee;
            color: #555;
            font-size: 14px;
        }}

        table tr:hover {{
            background: #f8f9ff;
        }}

        .footer {{
            background: #f8f9ff;
            border-top: 2px solid #eee;
            padding: 20px 40px;
            text-align: center;
            color: #666;
            font-size: 14px;
        }}

        .back-link {{
            display: inline-block;
            background: #667eea;
            color: white;
            padding: 10px 20px;
            border-radius: 6px;
            text-decoration: none;
            margin-bottom: 20px;
            font-weight: 600;
            transition: all 0.3s ease;
        }}

        .back-link:hover {{
            background: #764ba2;
            transform: translateX(-5px);
        }}

        @media (max-width: 768px) {{
            .content {{
                padding: 20px;
            }}

            header {{
                padding: 30px 20px;
            }}

            header h1 {{
                font-size: 24px;
            }}
        }}
    </style>
</head>
<body>
    <div class="container">
        <header>
            <h1>📄 {title}</h1>
            <p>FEFO System Documentation</p>
        </header>

        <div class="content">
            <a href="docs.html" class="back-link">← Back to Documentation</a>
            {html_content}
        </div>

        <div class="footer">
            <p>Last Updated: 2026-12-04 | Font: Kanit | Status: ✅ Ready</p>
        </div>
    </div>
</body>
</html>
'''
    
    with open(html_path, 'w', encoding='utf-8') as f:
        f.write(full_html)
    
    print(f"✅ Created: {os.path.basename(html_path)}")

# Main conversion
if __name__ == "__main__":
    base_path = r"D:\fefo_check_frontend"
    md_folder = os.path.join(base_path, "user_manal")
    html_folder = os.path.join(base_path, "public")
    
    files = [
        ("QUICKSTART.md", "Quick Start"),
        ("DATABASE.md", "Database Guide"),
        ("API_SPECIFICATION.md", "API Specification"),
        ("DATABASE_SETUP.md", "Database Setup"),
        ("KANIT_FONT_GUIDE.md", "Kanit Font Guide"),
        ("KANIT_FONT_COMPLETE.md", "Kanit Font Integration"),
        ("COMPLETION_CHECKLIST.md", "Completion Checklist"),
    ]
    
    for md_file, title in files:
        md_path = os.path.join(md_folder, md_file)
        html_file = md_file.replace(".md", ".html")
        html_path = os.path.join(html_folder, html_file)
        
        if os.path.exists(md_path):
            create_html_page(md_path, html_path, title)
        else:
            print(f"❌ Not found: {md_path}")
