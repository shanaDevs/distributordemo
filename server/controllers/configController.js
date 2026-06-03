const getConfig = (req, res) => {
    try {
        res.json({
            success: true,
            data: {
                currency: process.env.CURRENCY || 'USD'
            }
        });
    } catch (error) {
        console.error('Get config error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching configuration',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

module.exports = {
    getConfig
};

