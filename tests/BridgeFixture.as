package {
    import flash.display.Sprite;
    import flash.events.MouseEvent;
    import flash.text.TextField;
    import flash.text.TextFieldType;

    public class BridgeFixture extends Sprite {
        public function BridgeFixture() {
            var scene:TextField = new TextField();
            scene.name = "mainText";
            scene.width = 400;
            scene.htmlText = "<b>First scene</b>";
            addChild(scene);

            var button:Sprite = new Sprite();
            button.name = "nextButton";
            button.graphics.beginFill(0xDDDDDD);
            button.graphics.drawRect(0, 0, 180, 40);
            button.graphics.endFill();
            button.y = 100;
            button.mouseChildren = false;

            var label:TextField = new TextField();
            label.name = "buttonText";
            label.text = "Continue";
            label.width = 170;
            button.addChild(label);

            var tooltip:TextField = new TextField();
            tooltip.name = "mouseOverText";
            tooltip.text = "Advance to the next scene";
            tooltip.width = 200;
            tooltip.y = 160;
            tooltip.visible = false;
            tooltip.mouseEnabled = false;
            addChild(tooltip);
            button.addEventListener(MouseEvent.ROLL_OVER, function(event:MouseEvent):void {
                tooltip.visible = true;
            });
            button.addEventListener(MouseEvent.ROLL_OUT, function(event:MouseEvent):void {
                tooltip.visible = false;
            });

            button.addEventListener(MouseEvent.CLICK, function(event:MouseEvent):void {
                scene.htmlText = "<i>Second scene</i>";
            });
            addChild(button);

            var away:Sprite = new Sprite();
            away.graphics.beginFill(0xEEEEEE);
            away.graphics.drawRect(200, 100, 360, 40);
            away.graphics.endFill();
            addChild(away);

            var input:TextField = new TextField();
            input.name = "mainText";
            input.type = TextFieldType.INPUT;
            input.text = "Editable field";
            input.y = 200;
            addChild(input);
        }
    }
}
