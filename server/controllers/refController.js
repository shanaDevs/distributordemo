const refService = require('../services/refService');

async function list(req, res) {
    try {
        const { page, limit, search } = req.query;
        const data = await refService.listRefs({ page, limit, search });
        return res.json({ success: true, data });
    } catch (e) {
        console.error('Ref list error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to list refs' });
    }
}

async function getById(req, res) {
    try {
        const ref = await refService.getRefById(req.params.id);
        if (!ref) return res.status(404).json({ success: false, message: 'Ref not found' });
        return res.json({ success: true, data: ref });
    } catch (e) {
        console.error('Ref get error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to get ref' });
    }
}

async function create(req, res) {
    try {
        const ref = await refService.createRef(req.body);
        return res.status(201).json({ success: true, data: ref });
    } catch (e) {
        console.error('Ref create error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to create ref' });
    }
}

async function update(req, res) {
    try {
        const ref = await refService.updateRef(req.params.id, req.body);
        if (!ref) return res.status(404).json({ success: false, message: 'Ref not found' });
        return res.json({ success: true, data: ref });
    } catch (e) {
        console.error('Ref update error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to update ref' });
    }
}

async function remove(req, res) {
    try {
        const ref = await refService.deleteRef(req.params.id);
        if (!ref) return res.status(404).json({ success: false, message: 'Ref not found' });
        return res.json({ success: true, message: 'Ref deleted' });
    } catch (e) {
        console.error('Ref delete error:', e);
        return res.status(500).json({ success: false, message: e.message || 'Failed to delete ref' });
    }
}

async function sendWelcomeEmail(req, res) {
    try {
        const data = await refService.sendRefWelcomeCredentials(req.params.id);
        return res.json({
            success: true,
            message: `Verification and login details sent to ${data.email}`,
            data,
        });
    } catch (e) {
        console.error('Ref send welcome email error:', e);
        const status = e.status || 500;
        return res.status(status).json({
            success: false,
            message: e.message || 'Failed to send welcome email',
        });
    }
}

module.exports = { list, getById, create, update, remove, sendWelcomeEmail };
