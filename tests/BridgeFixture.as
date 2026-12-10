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
            button.addEventListener(MouseEvent.CLICK, function(event:MouseEvent):void {
                scene.htmlText = "<i>Second scene</i>";
            });
            addChild(button);

            var input:TextField = new TextField();
            input.name = "mainText";
            input.type = TextFieldType.INPUT;
            input.text = "Editable field";
            input.y = 200;
            addChild(input);
        }
    }
}
