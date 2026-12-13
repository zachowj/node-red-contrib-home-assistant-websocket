// Test-only node: hosts lib components in a real edit tray
module.exports = (RED) => {
    RED.nodes.registerType('tray-check', function (config) {
        RED.nodes.createNode(this, config);
    });
};
