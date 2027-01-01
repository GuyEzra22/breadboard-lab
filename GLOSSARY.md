# Breadboard Lab

A bench on the screen where one person builds circuits from the parts they really own, and sees how those circuits behave. These are the words the project uses for the board, the parts and the behavior.

## Language

### The board

**Hole**:
One place on the breadboard where a leg can go. It has a name like `a15` or `F+10`.
_Avoid_: pin, slot, tie point

**Strip**:
One piece of metal inside the board that joins the holes above it.
_Avoid_: row, bus, node

**Rail**:
One of the four long strips along the edges, for power. Named by side and sign: front +, front −, back +, back −.
_Avoid_: power bus, power line

**Split rails**:
A board whose rails have a gap halfway, so each rail is two strips.

**Held board**:
The whole breadboard picked up, so that it can be turned. Only offered when a part on it feels motion.

**Net**:
All the strips joined into one piece of metal by wires and by parts that join their own legs.
_Avoid_: trace, group

### Parts

**Part**:
A kind of thing in the kit, like "220 ohm resistor".
_Avoid_: component, device

**Own part**:
A part the person added with the form, because it isn't in the kit's list.
_Avoid_: custom part, user part

**Item**:
One part placed in a circuit. Two red LEDs on the board are two items of one part.
_Avoid_: instance, placed component

**Kit**:
All the parts the person owns, and how many of each.
_Avoid_: inventory, stock

**Leg**:
A metal end of a part that plugs into something. The ends of a wire are legs too.
_Avoid_: pin (in the code, `pins` lists a part's legs), lead, terminal

**Post**:
A place on a part where something else plugs in: a metal pin, or the jack for a plug.
_Avoid_: connector, header pin

**Loc**:
The place a leg is in: either a hole or a post.
_Avoid_: location, position (a position is a point in space)

**Join**:
Two legs or posts of one part that are the same metal inside it.

**Setting**:
Something you can change on an item after placing it, like the kind of LED or how far a screw is turned.
_Avoid_: option, property

**Surroundings**:
The light or temperature around one sensor. Each sensor has its own, and nothing else on the board changes it.
_Avoid_: environment, room, ambient

**Loose**:
An item with every leg in a hole, so it can be moved or turned as a whole.

### Behavior

**Circuit**:
A named set of items that is saved together.
_Avoid_: project, design, board

**Model**:
The rules for how one kind of part behaves electrically.
_Avoid_: simulator, driver

**Reading**:
What the simulation found for one item: its current, its voltage, and how bright it is.
_Avoid_: result, measurement

**Charge**:
The voltage a capacitor holds. It carries over from one moment to the next. Only charges and bits do that. Everything else is worked out again.

**Bit**:
One 1 or 0 that a chip remembers. A chip loses its bits when its power is gone.
_Avoid_: flag, value

**Flow**:
Current moving along something you can see. It is drawn as yellow dots.

**Warning**:
A plain-word message about a mistake. "Danger" means a real part would break or get hot. "Watch" means the circuit won't do what you expect.
_Avoid_: error, alert

**Controller**:
A part that runs the person's code, like the XIAO. In the app's text it goes by its own name.
_Avoid_: board (that's the breadboard), microcontroller (only where the word is explained), device

**Sketch**:
The code the person writes for one controller. The word comes from Arduino.
_Avoid_: script, source, project

**Upload**:
Putting a sketch on a controller. The controller keeps running its last upload, also while the sketch changes.
_Avoid_: flash, deploy, run

**Program**:
An uploaded sketch that is running. It starts with the power and stops with it.
_Avoid_: process, firmware

**Library**:
Code from others that a sketch can include, like the one that knows how to read the motion sensor.
_Avoid_: package, dependency, module

**Message**:
Bytes that a program sends to one chip over shared wires, together with the chip's answer.
_Avoid_: transaction, packet

**Dimmed pin**:
A pin that the program switches on and off very fast, so that an LED looks less bright.
_Avoid_: PWM (only where the word is explained), analog output

**Serial Monitor**:
The place where a person reads what a program prints, and sends text back to it.
_Avoid_: console, terminal, log

**Note**:
A message about code that does nothing on the real board either, like switching a pin that isn't an output. It is shown with the output of the build.
_Avoid_: warning (that's about the circuit)

**Conductor**:
An item that only passes current on, like a wire or a pressed button. Conductors get the blame in a short circuit.

### The bench

**Bin**:
The box in the tray that holds one part.
_Avoid_: card, tile

**Ghost**:
The see-through part that shows where the thing in your hand would go.
_Avoid_: preview

**Hologram**:
The green outline that shows where the guide wants a part.

**Guide**:
The step-by-step first build.
_Avoid_: tutorial, onboarding
