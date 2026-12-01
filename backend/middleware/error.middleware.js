
const errorMiddleware = (err, req, res, next) => {
    const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
    res.status(statusCode);

    console.error("Global Error Handler:", err.message);
    if (process.env.NODE_ENV !== 'production') {
        console.error(err.stack);
    }

    res.json({
        message: err.message,
        // Optionally include stack trace in development
        stack: process.env.NODE_ENV === 'production' ? null : err.stack,
    });
};

module.exports = errorMiddleware;
