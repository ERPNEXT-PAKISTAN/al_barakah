import json
import frappe


def repair_navigation():
    page = frappe.db.exists('Page', 'abc-material-transfer')
    if not page:
        frappe.throw('ABC Material Transfer Page did not sync')
    icon = frappe.db.exists('Desktop Icon', 'Al-Barakah')
    if not icon:
        doc = frappe.new_doc('Desktop Icon')
        doc.update({'label': 'Al-Barakah', 'icon_type': 'App', 'app': 'al_barakah', 'link_type': 'External', 'link': '/desk/abc-material-transfers', 'logo_url': '/assets/al_barakah/images/logo.jpg', 'standard': 1, 'hidden': 0})
        doc.insert(ignore_permissions=True)
    else:
        frappe.db.set_value('Desktop Icon', icon, {'app': 'al_barakah', 'icon_type': 'App', 'link': '/desk/abc-material-transfers', 'logo_url': '/assets/al_barakah/images/logo.jpg', 'standard': 1, 'hidden': 0}, update_modified=False)
    main = frappe.get_doc('Workspace', 'Al-Barakah')
    if not any(row.type == 'Link' and row.link_to == page for row in main.links):
        main.append('links', {'type': 'Card Break', 'label': 'Material Transfer'})
        main.append('links', {'type': 'Link', 'label': 'ABC Material Transfer', 'link_type': 'Page', 'link_to': page})
    blocks = json.loads(main.content or '[]')
    if not any(row.get('id') == 'ab-transfer' for row in blocks):
        blocks.insert(2, {'id': 'ab-transfer', 'type': 'card', 'data': {'card_name': 'Material Transfer', 'col': 4}})
    main.content = json.dumps(blocks)
    main.save(ignore_permissions=True)
    sidebar = frappe.db.exists('Workspace', 'Material Transfers')
    if not sidebar:
        sidebar = frappe.new_doc('Workspace')
        sidebar.update({'label': 'Material Transfers', 'title': 'Material Transfers', 'module': 'Al-Barakah', 'type': 'Link', 'link_type': 'Page', 'link_to': page, 'public': 1, 'is_hidden': 0, 'content': '[]', 'icon': 'arrow-right-left'})
        sidebar.insert(ignore_permissions=True)
    frappe.db.commit()
    frappe.cache.delete_key('desktop_icons')
    frappe.cache.delete_key('bootinfo')
    return {'page': page, 'desktop_icon': 'Al-Barakah', 'sidebar': 'Material Transfers', 'workspace_links': len(main.links)}


def inspect_navigation(user='techcraft986@gmail.com'):
    from frappe.desk.doctype.desktop_icon.desktop_icon import get_desktop_icons
    from frappe.desk.doctype.desktop_settings.desktop_settings import get_desktop_page
    frappe.set_user(user)
    frappe.cache.delete_key('desktop_icons')
    icons = get_desktop_icons(user=user, bootinfo=frappe._dict(module_sidebars={}))
    main = frappe.get_doc('Workspace', 'Al-Barakah')
    sidebar = frappe.get_doc('Workspace', 'Material Transfers')
    return {
        'desktop_page': get_desktop_page(),
        'icon_visible_for_user': any(x.name == 'Al-Barakah' and not x.hidden for x in icons),
        'page_exists': bool(frappe.db.exists('Page', 'abc-material-transfer')),
        'workspace_link': any(x.link_to == 'abc-material-transfer' for x in main.links),
        'workspace_card': any(x.get('data', {}).get('card_name') == 'Material Transfer' for x in json.loads(main.content or '[]')),
        'sidebar_link': (sidebar.type, sidebar.link_type, sidebar.link_to, sidebar.public, sidebar.is_hidden),
    }


def inspect_transfer_access(user='techcraft986@gmail.com'):
    frappe.set_user(user)
    return {
        'can_read': frappe.has_permission('Stock Entry', 'read', doc='MAT-STE-2026-00001'),
        'rows': frappe.get_list('Stock Entry', fields=['name', 'purpose', 'docstatus'], filters={'purpose': 'Material Transfer', 'docstatus': 1}, order_by='posting_date desc, creation desc', limit_page_length=10),
    }


def make_transfer_history_workspace():
    doc = frappe.get_doc('Workspace', 'Material Transfers')
    doc.type = 'Workspace'
    doc.link_type = None
    doc.link_to = None
    doc.content = json.dumps([
        {'id': 'mt-header', 'type': 'header', 'data': {'text': '<span class="h3"><b>Material Transfers</b></span>', 'col': 12}},
        {'id': 'mt-new', 'type': 'shortcut', 'data': {'shortcut_name': 'New Material Transfer', 'col': 4}},
        {'id': 'mt-list', 'type': 'quick_list', 'data': {'quick_list_name': 'Submitted Material Transfers', 'col': 12}},
    ])
    doc.set('shortcuts', [])
    doc.append('shortcuts', {'type': 'Page', 'link_to': 'abc-material-transfer', 'label': 'New Material Transfer'})
    doc.set('quick_lists', [])
    doc.append('quick_lists', {'document_type': 'Stock Entry', 'label': 'Submitted Material Transfers', 'quick_list_filter': json.dumps({'purpose': 'Material Transfer', 'docstatus': 1})})
    doc.save(ignore_permissions=True)
    frappe.db.commit()
    frappe.clear_cache()
    return {'workspace': doc.name, 'type': doc.type, 'quick_list': doc.quick_lists[0].quick_list_filter}


def register_multi_transfer():
    page = 'abc-multi-material-transfer'
    if not frappe.db.exists('Page', page):
        frappe.throw('ABC Multi Material Transfer Page did not sync')
    main = frappe.get_doc('Workspace', 'Al-Barakah')
    if not any(row.type == 'Link' and row.link_to == page for row in main.links):
        row = main.append('links', {'type': 'Link', 'label': 'ABC Multi Material Transfer', 'link_type': 'Page', 'link_to': page})
        main.links.remove(row)
        position = next((i + 1 for i, existing in enumerate(main.links) if existing.link_to == 'abc-material-transfer'), len(main.links))
        main.links.insert(position, row)
    main.save(ignore_permissions=True)
    history = frappe.get_doc('Workspace', 'Material Transfers')
    if not any(shortcut.type == 'Page' and shortcut.link_to == page for shortcut in history.shortcuts):
        history.append('shortcuts', {'type': 'Page', 'link_to': page, 'label': 'New Multi Material Transfer'})
    blocks = json.loads(history.content or '[]')
    if not any(block.get('id') == 'mt-multi' for block in blocks):
        blocks.insert(2, {'id': 'mt-multi', 'type': 'shortcut', 'data': {'shortcut_name': 'New Multi Material Transfer', 'col': 4}})
    history.content = json.dumps(blocks)
    history.save(ignore_permissions=True)
    sidebar = frappe.db.exists('Workspace', 'Multi Material Transfer')
    if not sidebar:
        sidebar = frappe.new_doc('Workspace')
        sidebar.update({'label': 'Multi Material Transfer', 'title': 'Multi Material Transfer', 'module': 'Al-Barakah', 'type': 'Link', 'link_type': 'Page', 'link_to': page, 'public': 1, 'is_hidden': 0, 'content': '[]', 'icon': 'arrow-right-left'})
        sidebar.insert(ignore_permissions=True)
    frappe.db.commit()
    frappe.clear_cache()
    return {'page': page, 'workspace_link': True, 'sidebar': 'Multi Material Transfer', 'history_shortcut': True}


def inspect_multi_page_assets():
    from frappe.desk.desk_page import get
    page = get('abc-multi-material-transfer')
    return {
        'dynamic': bool(getattr(page, '_dynamic_page', False)),
        'date_full_width': "fieldname === 'posting_date'" in page.script,
        'compact_rows': 'padding:2px 0' in page.script,
        'warehouse_fields': all(name in page.script for name in ('source_warehouse', 'target_warehouse')),
    }


def inspect_history_page(user='techcraft986@gmail.com'):
    from al_barakah.api.transfer_history import get_transfers
    frappe.set_user(user)
    result = get_transfers()
    return {'counts': result['counts'], 'first_entries': [row['name'] for row in result['entries'][:5]], 'item_rows': len(result['entries'][0]['items']) if result['entries'] else 0}


def finish_history_navigation():
    from frappe.desk.doctype.custom_sidebar.custom_sidebar import add_site_sidebar_item
    page = 'abc-material-transfers'
    if not frappe.db.exists('Page', page):
        frappe.throw('Material Transfers Page did not sync')
    main = frappe.get_doc('Workspace', 'Al-Barakah')
    if not any(row.type == 'Link' and row.link_to == page for row in main.links):
        row = main.append('links', {'type': 'Link', 'label': 'Material Transfer Entries', 'link_type': 'Page', 'link_to': page})
        main.links.remove(row)
        position = next((i + 1 for i, existing in enumerate(main.links) if existing.link_to == 'abc-multi-material-transfer'), len(main.links))
        main.links.insert(position, row)
        main.save(ignore_permissions=True)
    add_site_sidebar_item('Al-Barakah', {'type': 'Link', 'label': 'Material Transfer Entries', 'link_type': 'Page', 'link_to': page, 'icon': 'list'})
    for name in ('Material Transfers', 'Multi Material Transfer'):
        if frappe.db.exists('Workspace', name):
            frappe.delete_doc('Workspace', name, ignore_permissions=True)
    frappe.db.commit()
    frappe.clear_cache()
    return {'page': page, 'removed_workspaces': ['Material Transfers', 'Multi Material Transfer'], 'workspace_link': True}


def inspect_history_navigation():
    main = frappe.get_doc('Workspace', 'Al-Barakah')
    sidebar = frappe.get_doc('Custom Sidebar', 'uen6ahtpk2')
    return {
        'old_workspaces': [name for name in ('Material Transfers', 'Multi Material Transfer') if frappe.db.exists('Workspace', name)],
        'workspace_link': [(row.label, row.link_to) for row in main.links if row.link_to == 'abc-material-transfers'],
        'sidebar_link': [(row.label, row.link_type, row.link_to) for row in sidebar.sidebar_items if row.link_to == 'abc-material-transfers'],
    }


def inspect_history_layout():
    from frappe.desk.desk_page import get
    page = get('abc-material-transfers')
    return {
        'dynamic': bool(getattr(page, '_dynamic_page', False)),
        'explicit_column_widths': '<col style="width:12%"><col style="width:9%"><col style="width:32%">' in page.script,
    }
